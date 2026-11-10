/**
 * @file TripLedger · 备份恢复批量写入
 * @description
 * POST /api/import/expenses-batch
 * body: { expenses: [{ spaceId, date, time, ... }, ...] } 最多 500 条
 * 服务端事务循环 $app.save，避免前端上万次 create。
 */

routerAdd(
  'POST',
  '/api/import/expenses-batch',
  function (e) {
    var MAX_BATCH = 500

    var isSpaceMember = function (userId, spaceId) {
      try {
        $app.findFirstRecordByFilter(
          'space_members',
          'user = {:uid} && space = {:sid}',
          { uid: userId, sid: spaceId },
        )
        return true
      } catch (err) {
        return false
      }
    }

    var asString = function (v) {
      if (v == null) return ''
      return String(v)
    }

    var asNumber = function (v) {
      var n = Number(v)
      return isFinite(n) ? n : 0
    }

    var normalizeTx = function (raw) {
      var v = asString(raw).trim()
      return v === 'income' ? 'income' : 'expense'
    }

    try {
      var info = e.requestInfo()
      var auth = e.auth || (info && info.auth)
      if (!auth || !auth.id) {
        throw new ApiError(401, '请先登录')
      }
      var userId = String(auth.id)

      var body = (info && info.body) || {}
      var list = body.expenses
      if (!list || typeof list !== 'object' || typeof list.length !== 'number') {
        throw new ApiError(400, '缺少 expenses 数组')
      }
      if (list.length === 0) {
        return e.json(200, { inserted: 0, skipped: 0 })
      }
      if (list.length > MAX_BATCH) {
        throw new ApiError(400, '单批最多 ' + MAX_BATCH + ' 条')
      }

      // 收集本批涉及的 spaceId，统一鉴权（成员才可写入）
      var spaceIds = []
      var seenSpace = {}
      for (var i = 0; i < list.length; i++) {
        var sid = asString(list[i] && list[i].spaceId).trim()
        if (!sid || seenSpace[sid]) continue
        seenSpace[sid] = true
        spaceIds.push(sid)
      }
      if (spaceIds.length === 0) {
        throw new ApiError(400, '账单缺少有效 spaceId')
      }

      var isSuper = false
      try {
        isSuper = !!(e.hasSuperuserAuth && e.hasSuperuserAuth())
      } catch (ignore) {
        isSuper = false
      }
      if (!isSuper) {
        for (var s = 0; s < spaceIds.length; s++) {
          if (!isSpaceMember(userId, spaceIds[s])) {
            throw new ApiError(403, '无权写入账本 ' + spaceIds[s])
          }
        }
      }

      var collection = $app.findCollectionByNameOrId('expenses')
      var inserted = 0
      var skipped = 0

      $app.runInTransaction(function (txApp) {
        for (var j = 0; j < list.length; j++) {
          var row = list[j] || {}
          var spaceId = asString(row.spaceId).trim()
          if (!spaceId) {
            skipped++
            continue
          }

          var record = new Record(collection)
          record.set('space', spaceId)
          record.set('createdBy', userId)
          record.set('date', asString(row.date).trim())
          record.set('time', asString(row.time).trim())
          record.set('location', asString(row.location))
          record.set('tripName', asString(row.tripName))
          record.set('category', asString(row.category) || '其他')
          record.set('item', asString(row.item))
          record.set('amount', asNumber(row.amount))
          record.set('currency', asString(row.currency).trim() || 'CNY')
          record.set('paymentMethod', asString(row.paymentMethod))
          record.set('receipt', asString(row.receipt))
          record.set('note', asString(row.note))
          record.set('transactionType', normalizeTx(row.transactionType))

          if (row.metadata && typeof row.metadata === 'object') {
            record.set('metadata', row.metadata)
          } else {
            record.set('metadata', null)
          }

          txApp.save(record)
          inserted++
        }
      })

      return e.json(200, {
        inserted: inserted,
        skipped: skipped,
      })
    } catch (err) {
      if (err && typeof err.status === 'number' && err.status >= 400) throw err
      var msg = err && err.message ? String(err.message) : String(err)
      console.log('[expenses-batch] error: ' + msg)
      throw new ApiError(500, 'expenses-batch failed: ' + msg)
    }
  },
  $apis.requireAuth(),
)
