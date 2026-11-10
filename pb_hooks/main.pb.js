/**
 * @file TripLedger · PocketBase JS hooks（跨账本聚合）
 * @description
 * GET /api/stats/cross-space
 * PB JSVM 对 router 回调的作用域隔离很严：辅助函数必须写在 handler 内部。
 */

routerAdd(
  'GET',
  '/api/stats/cross-space',
  function (e) {
    var MAX_SPACES = 40
    var ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

    var monthCutoffIso = function (monthsBack) {
      var now = new Date()
      var start = new Date(now.getFullYear(), now.getMonth() - (monthsBack - 1), 1)
      var y = start.getFullYear()
      var m = String(start.getMonth() + 1)
      if (m.length < 2) m = '0' + m
      return y + '-' + m + '-01'
    }

    var todayIso = function () {
      var now = new Date()
      var y = now.getFullYear()
      var m = String(now.getMonth() + 1)
      var d = String(now.getDate())
      if (m.length < 2) m = '0' + m
      if (d.length < 2) d = '0' + d
      return y + '-' + m + '-' + d
    }

    var parseSpaceIds = function (query) {
      var raw = query['spaceIds']
      var parts = []
      if (raw && typeof raw === 'object' && typeof raw.length === 'number') {
        for (var i = 0; i < raw.length; i++) parts.push(String(raw[i] || ''))
      } else if (raw != null) {
        parts.push(String(raw))
      }
      var out = []
      var seen = {}
      for (var p = 0; p < parts.length; p++) {
        var chunks = String(parts[p]).split(',')
        for (var c = 0; c < chunks.length; c++) {
          var id = String(chunks[c] || '').trim()
          if (!id || seen[id]) continue
          seen[id] = true
          out.push(id)
        }
      }
      return out
    }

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

    var isFiniteNumber = function (n) {
      return typeof n === 'number' && isFinite(n)
    }

    var sumByCurrency = function (spaceId, startDate, endDate, txType) {
      // DynamicModel：0 → int64；-0 → float64（SUM(amount) 为浮点）
      var rows = arrayOf(
        new DynamicModel({
          currency: '',
          total: -0,
        }),
      )
      $app
        .db()
        .newQuery(
          "SELECT COALESCE(NULLIF(TRIM(currency), ''), 'CNY') AS currency, " +
            'COALESCE(SUM(amount), 0) AS total ' +
            'FROM expenses ' +
            'WHERE space = {:spaceId} ' +
            'AND date >= {:startDate} ' +
            'AND date <= {:endDate} ' +
            "AND COALESCE(NULLIF(TRIM(transactionType), ''), 'expense') = {:txType} " +
            "GROUP BY COALESCE(NULLIF(TRIM(currency), ''), 'CNY')",
        )
        .bind({
          spaceId: spaceId,
          startDate: startDate,
          endDate: endDate,
          txType: txType,
        })
        .all(rows)

      var byCurrency = {}
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i]
        var code = String(row.currency || 'CNY').trim().toUpperCase() || 'CNY'
        var total = Number(row.total)
        if (!isFiniteNumber(total)) continue
        byCurrency[code] = (byCurrency[code] || 0) + total
      }
      return byCurrency
    }

    var monthlyExpenseByCurrency = function (spaceId, startDate, endDate) {
      var rows = arrayOf(
        new DynamicModel({
          month: '',
          currency: '',
          total: -0,
        }),
      )
      $app
        .db()
        .newQuery(
          'SELECT substr(date, 1, 7) AS month, ' +
            "COALESCE(NULLIF(TRIM(currency), ''), 'CNY') AS currency, " +
            'COALESCE(SUM(amount), 0) AS total ' +
            'FROM expenses ' +
            'WHERE space = {:spaceId} ' +
            'AND date >= {:startDate} ' +
            'AND date <= {:endDate} ' +
            "AND COALESCE(NULLIF(TRIM(transactionType), ''), 'expense') = 'expense' " +
            'AND length(date) >= 7 ' +
            "GROUP BY substr(date, 1, 7), COALESCE(NULLIF(TRIM(currency), ''), 'CNY') " +
            'ORDER BY month ASC',
        )
        .bind({
          spaceId: spaceId,
          startDate: startDate,
          endDate: endDate,
        })
        .all(rows)

      var byMonth = {}
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i]
        var month = String(row.month || '').trim()
        if (!/^\d{4}-\d{2}$/.test(month)) continue
        var code = String(row.currency || 'CNY').trim().toUpperCase() || 'CNY'
        var total = Number(row.total)
        if (!isFiniteNumber(total)) continue
        if (!byMonth[month]) byMonth[month] = {}
        byMonth[month][code] = (byMonth[month][code] || 0) + total
      }

      var months = Object.keys(byMonth).sort()
      var out = []
      for (var m = 0; m < months.length; m++) {
        out.push({
          month: months[m],
          byCurrency: byMonth[months[m]],
        })
      }
      return out
    }

    try {
      var info = e.requestInfo()
      var auth = e.auth || (info && info.auth)
      if (!auth || !auth.id) {
        throw new ApiError(401, '请先登录')
      }
      var userId = String(auth.id)

      var query = (info && info.query) || {}
      var spaceIds = parseSpaceIds(query)
      if (spaceIds.length === 0) {
        throw new ApiError(400, '缺少 spaceIds')
      }
      if (spaceIds.length > MAX_SPACES) {
        throw new ApiError(400, '账本数量过多（最多 ' + MAX_SPACES + '）')
      }

      var startDate = String(query.startDate || '').trim()
      var endDate = String(query.endDate || '').trim()
      if (!ISO_DAY.test(startDate)) startDate = monthCutoffIso(6)
      if (!ISO_DAY.test(endDate)) endDate = todayIso()
      if (startDate > endDate) {
        throw new ApiError(400, 'startDate 不能晚于 endDate')
      }

      var isSuper = false
      try {
        isSuper = !!(e.hasSuperuserAuth && e.hasSuperuserAuth())
      } catch (ignore) {
        isSuper = false
      }
      if (!isSuper) {
        for (var i = 0; i < spaceIds.length; i++) {
          if (!isSpaceMember(userId, spaceIds[i])) {
            throw new ApiError(403, '无权访问账本 ' + spaceIds[i])
          }
        }
      }

      var spaces = []
      for (var s = 0; s < spaceIds.length; s++) {
        var spaceId = spaceIds[s]
        spaces.push({
          spaceId: spaceId,
          expenseByCurrency: sumByCurrency(spaceId, startDate, endDate, 'expense'),
          incomeByCurrency: sumByCurrency(spaceId, startDate, endDate, 'income'),
          monthlyExpense: monthlyExpenseByCurrency(spaceId, startDate, endDate),
        })
      }

      return e.json(200, {
        startDate: startDate,
        endDate: endDate,
        spaces: spaces,
      })
    } catch (err) {
      if (err && typeof err.status === 'number' && err.status >= 400) throw err
      var msg = err && err.message ? String(err.message) : String(err)
      console.log('[cross-space] error: ' + msg)
      throw new ApiError(500, 'cross-space failed: ' + msg)
    }
  },
  $apis.requireAuth(),
)
