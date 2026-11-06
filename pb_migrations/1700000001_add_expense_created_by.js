/// <reference path="../pb_data/types.d.ts" />
/**
 * expenses.createdBy → users（选填关系，记录账单创建者）
 * 收编自 scripts/patch-expense-created-by.mjs
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    const expenses = app.findCollectionByNameOrId('expenses')
    // 不可仅靠 getByName 不抛错就 return（部分环境字段缺失也不抛）
    let exists = false
    try {
      const field = expenses.fields.getByName('createdBy')
      exists = !!(field && String(field.name || '') === 'createdBy')
    } catch (_) {
      exists = false
    }
    if (exists) return
    expenses.fields.add(
      new RelationField({
        name: 'createdBy',
        required: false,
        collectionId: users.id,
        cascadeDelete: false,
        maxSelect: 1,
        minSelect: 0,
      }),
    )
    app.save(expenses)
  },
  (app) => {
    const expenses = app.findCollectionByNameOrId('expenses')
    try {
      const field = expenses.fields.getByName('createdBy')
      expenses.fields.removeById(field.id)
      app.save(expenses)
    } catch (_) {
      // 已不存在
    }
  },
)
