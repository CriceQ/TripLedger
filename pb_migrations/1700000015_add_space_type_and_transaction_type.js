/// <reference path="../pb_data/types.d.ts" />
/**
 * spaces.spaceType（travel | daily）+ expenses.transactionType（expense | income）
 * 旧数据回填：账本 → travel，账单 → expense。
 */
migrate(
  (app) => {
    const spaces = app.findCollectionByNameOrId('spaces')
    const expenses = app.findCollectionByNameOrId('expenses')

    function hasField(collection, name) {
      try {
        const field = collection.fields.getByName(name)
        return !!(field && String(field.name || '') === name)
      } catch (_) {
        return false
      }
    }

    if (!hasField(spaces, 'spaceType')) {
      spaces.fields.add(
        new TextField({
          name: 'spaceType',
          required: false,
          max: 32,
        }),
      )
      app.save(spaces)
    }

    if (!hasField(expenses, 'transactionType')) {
      expenses.fields.add(
        new TextField({
          name: 'transactionType',
          required: false,
          max: 32,
        }),
      )
      app.save(expenses)
    }

    // 回填旧记录（空 / 缺省 → travel / expense）
    const spaceRows = app.findAllRecords(spaces.id)
    for (const row of spaceRows) {
      const current = String(row.get('spaceType') || '').trim()
      if (current === 'travel' || current === 'daily') continue
      row.set('spaceType', 'travel')
      app.save(row)
    }

    const expenseRows = app.findAllRecords(expenses.id)
    for (const row of expenseRows) {
      const current = String(row.get('transactionType') || '').trim()
      if (current === 'expense' || current === 'income') continue
      row.set('transactionType', 'expense')
      app.save(row)
    }
  },
  (app) => {
    const spaces = app.findCollectionByNameOrId('spaces')
    const expenses = app.findCollectionByNameOrId('expenses')
    try {
      const field = spaces.fields.getByName('spaceType')
      spaces.fields.removeById(field.id)
      app.save(spaces)
    } catch (_) {
      // 已不存在
    }
    try {
      const field = expenses.fields.getByName('transactionType')
      expenses.fields.removeById(field.id)
      app.save(expenses)
    } catch (_) {
      // 已不存在
    }
  },
)
