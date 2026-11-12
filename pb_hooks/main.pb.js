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

/**
 * P1：日常账本统计聚合
 * GET /api/stats/daily-summary?spaceId=&startDate=&endDate=
 * - 总收支 / 分类支出 / 按月收支：按币种原金额
 * - 跨度 ≤31 天时额外返回按日聚合；更长区间不返回 daily，避免过大
 */
routerAdd(
  'GET',
  '/api/stats/daily-summary',
  function (e) {
    var ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

    var isFiniteNumber = function (n) {
      return typeof n === 'number' && isFinite(n)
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

    var inclusiveDaySpan = function (startDate, endDate) {
      var a = String(startDate).split('-')
      var b = String(endDate).split('-')
      if (a.length < 3 || b.length < 3) return 0
      var start = new Date(Number(a[0]), Number(a[1]) - 1, Number(a[2]))
      var end = new Date(Number(b[0]), Number(b[1]) - 1, Number(b[2]))
      var diff = Math.round((end.getTime() - start.getTime()) / 86400000)
      return diff < 0 ? 0 : diff + 1
    }

    var sumByCurrency = function (spaceId, startDate, endDate, txType) {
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

    /**
     * 区间内指定收支类型的账单笔数（供「共 X 笔」）。
     * 用 .one() + REAL，避免 COUNT 整型写不进 DynamicModel 导致恒为 0。
     */
    var countByTxType = function (spaceId, startDate, endDate, txType) {
      var row = new DynamicModel({
        total: -0,
      })
      try {
        $app
          .db()
          .newQuery(
            'SELECT CAST(COUNT(*) AS REAL) AS total FROM expenses ' +
              'WHERE space = {:spaceId} ' +
              'AND date >= {:startDate} ' +
              'AND date <= {:endDate} ' +
              "AND COALESCE(NULLIF(TRIM(transactionType), ''), 'expense') = {:txType}",
          )
          .bind({
            spaceId: spaceId,
            startDate: startDate,
            endDate: endDate,
            txType: txType,
          })
          .one(row)
      } catch (countErr) {
        return 0
      }
      var n = Number(row.total)
      if (!isFiniteNumber(n) || n < 0) return 0
      return Math.floor(n)
    }

    var sumByCategoryCurrency = function (spaceId, startDate, endDate, txType) {
      var rows = arrayOf(
        new DynamicModel({
          category: '',
          currency: '',
          total: -0,
        }),
      )
      $app
        .db()
        .newQuery(
          "SELECT COALESCE(NULLIF(TRIM(category), ''), '其他') AS category, " +
            "COALESCE(NULLIF(TRIM(currency), ''), 'CNY') AS currency, " +
            'COALESCE(SUM(amount), 0) AS total ' +
            'FROM expenses ' +
            'WHERE space = {:spaceId} ' +
            'AND date >= {:startDate} ' +
            'AND date <= {:endDate} ' +
            "AND COALESCE(NULLIF(TRIM(transactionType), ''), 'expense') = {:txType} " +
            "GROUP BY COALESCE(NULLIF(TRIM(category), ''), '其他'), " +
            "COALESCE(NULLIF(TRIM(currency), ''), 'CNY')",
        )
        .bind({
          spaceId: spaceId,
          startDate: startDate,
          endDate: endDate,
          txType: txType,
        })
        .all(rows)

      var out = {}
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i]
        var cat = String(row.category || '其他').trim() || '其他'
        var code = String(row.currency || 'CNY').trim().toUpperCase() || 'CNY'
        var total = Number(row.total)
        if (!isFiniteNumber(total)) continue
        if (!out[cat]) out[cat] = {}
        out[cat][code] = (out[cat][code] || 0) + total
      }
      return out
    }

    var monthlyByCurrency = function (spaceId, startDate, endDate) {
      var rows = arrayOf(
        new DynamicModel({
          month: '',
          tx: '',
          currency: '',
          total: -0,
        }),
      )
      $app
        .db()
        .newQuery(
          'SELECT substr(date, 1, 7) AS month, ' +
            "COALESCE(NULLIF(TRIM(transactionType), ''), 'expense') AS tx, " +
            "COALESCE(NULLIF(TRIM(currency), ''), 'CNY') AS currency, " +
            'COALESCE(SUM(amount), 0) AS total ' +
            'FROM expenses ' +
            'WHERE space = {:spaceId} ' +
            'AND date >= {:startDate} ' +
            'AND date <= {:endDate} ' +
            'AND length(date) >= 7 ' +
            'GROUP BY substr(date, 1, 7), ' +
            "COALESCE(NULLIF(TRIM(transactionType), ''), 'expense'), " +
            "COALESCE(NULLIF(TRIM(currency), ''), 'CNY') " +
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
        var tx = String(row.tx || 'expense').trim() || 'expense'
        var code = String(row.currency || 'CNY').trim().toUpperCase() || 'CNY'
        var total = Number(row.total)
        if (!isFiniteNumber(total)) continue
        if (!byMonth[month]) {
          byMonth[month] = { expenseByCurrency: {}, incomeByCurrency: {} }
        }
        var bucket =
          tx === 'income'
            ? byMonth[month].incomeByCurrency
            : byMonth[month].expenseByCurrency
        bucket[code] = (bucket[code] || 0) + total
      }

      var months = Object.keys(byMonth).sort()
      var out = []
      for (var m = 0; m < months.length; m++) {
        out.push({
          month: months[m],
          expenseByCurrency: byMonth[months[m]].expenseByCurrency,
          incomeByCurrency: byMonth[months[m]].incomeByCurrency,
        })
      }
      return out
    }

    var dailyByCurrency = function (spaceId, startDate, endDate) {
      var rows = arrayOf(
        new DynamicModel({
          day: '',
          tx: '',
          currency: '',
          total: -0,
        }),
      )
      $app
        .db()
        .newQuery(
          'SELECT substr(date, 1, 10) AS day, ' +
            "COALESCE(NULLIF(TRIM(transactionType), ''), 'expense') AS tx, " +
            "COALESCE(NULLIF(TRIM(currency), ''), 'CNY') AS currency, " +
            'COALESCE(SUM(amount), 0) AS total ' +
            'FROM expenses ' +
            'WHERE space = {:spaceId} ' +
            'AND date >= {:startDate} ' +
            'AND date <= {:endDate} ' +
            'AND length(date) >= 10 ' +
            'GROUP BY substr(date, 1, 10), ' +
            "COALESCE(NULLIF(TRIM(transactionType), ''), 'expense'), " +
            "COALESCE(NULLIF(TRIM(currency), ''), 'CNY') " +
            'ORDER BY day ASC',
        )
        .bind({
          spaceId: spaceId,
          startDate: startDate,
          endDate: endDate,
        })
        .all(rows)

      var byDay = {}
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i]
        var day = String(row.day || '').trim()
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue
        var tx = String(row.tx || 'expense').trim() || 'expense'
        var code = String(row.currency || 'CNY').trim().toUpperCase() || 'CNY'
        var total = Number(row.total)
        if (!isFiniteNumber(total)) continue
        if (!byDay[day]) {
          byDay[day] = { expenseByCurrency: {}, incomeByCurrency: {} }
        }
        var bucket =
          tx === 'income'
            ? byDay[day].incomeByCurrency
            : byDay[day].expenseByCurrency
        bucket[code] = (bucket[code] || 0) + total
      }

      var days = Object.keys(byDay).sort()
      var out = []
      for (var d = 0; d < days.length; d++) {
        out.push({
          date: days[d],
          expenseByCurrency: byDay[days[d]].expenseByCurrency,
          incomeByCurrency: byDay[days[d]].incomeByCurrency,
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

      var spaceId = String(query.spaceId || '').trim()
      var startDate = String(query.startDate || '').trim()
      var endDate = String(query.endDate || '').trim()
      if (!spaceId) throw new ApiError(400, '缺少 spaceId')
      if (!ISO_DAY.test(startDate) || !ISO_DAY.test(endDate)) {
        throw new ApiError(400, 'startDate/endDate 须为 YYYY-MM-DD')
      }
      if (startDate > endDate) {
        throw new ApiError(400, 'startDate 不能晚于 endDate')
      }

      var isSuper = false
      try {
        isSuper = !!(e.hasSuperuserAuth && e.hasSuperuserAuth())
      } catch (ignore) {
        isSuper = false
      }
      if (!isSuper && !isSpaceMember(userId, spaceId)) {
        throw new ApiError(403, '无权访问该账本')
      }

      var daySpan = inclusiveDaySpan(startDate, endDate)
      var expenseCount = countByTxType(spaceId, startDate, endDate, 'expense')
      var incomeCount = countByTxType(spaceId, startDate, endDate, 'income')
      var payload = {
        spaceId: spaceId,
        startDate: startDate,
        endDate: endDate,
        daySpan: daySpan,
        expenseCount: expenseCount,
        incomeCount: incomeCount,
        totalCount: expenseCount + incomeCount,
        expenseByCurrency: sumByCurrency(spaceId, startDate, endDate, 'expense'),
        incomeByCurrency: sumByCurrency(spaceId, startDate, endDate, 'income'),
        expenseByCategory: sumByCategoryCurrency(
          spaceId,
          startDate,
          endDate,
          'expense',
        ),
        incomeByCategory: sumByCategoryCurrency(
          spaceId,
          startDate,
          endDate,
          'income',
        ),
        monthly: monthlyByCurrency(spaceId, startDate, endDate),
      }
      // 仅短区间附带按日聚合，供日历/每日图
      if (daySpan > 0 && daySpan <= 31) {
        payload.daily = dailyByCurrency(spaceId, startDate, endDate)
      }

      return e.json(200, payload)
    } catch (err) {
      if (err && typeof err.status === 'number' && err.status >= 400) throw err
      var msg = err && err.message ? String(err.message) : String(err)
      console.log('[daily-summary] error: ' + msg)
      throw new ApiError(500, 'daily-summary failed: ' + msg)
    }
  },
  $apis.requireAuth(),
)
