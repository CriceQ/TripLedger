/// <reference path="../pb_data/types.d.ts" />
/**
 * expenses.metadata（选填 JSON，分类专属扩展）
 * 收编自 scripts/add-expense-metadata.mjs
 */
migrate(
  (app) => {
    const expenses = app.findCollectionByNameOrId('expenses')
    let exists = false
    try {
      const field = expenses.fields.getByName('metadata')
      exists = !!(field && String(field.name || '') === 'metadata')
    } catch (_) {
      exists = false
    }
    if (exists) return
    expenses.fields.add(
      new JSONField({
        name: 'metadata',
        required: false,
        maxSize: 2000000,
      }),
    )
    app.save(expenses)
  },
  (app) => {
    const expenses = app.findCollectionByNameOrId('expenses')
    try {
      const field = expenses.fields.getByName('metadata')
      expenses.fields.removeById(field.id)
      app.save(expenses)
    } catch (_) {
      // 已不存在
    }
  },
)
