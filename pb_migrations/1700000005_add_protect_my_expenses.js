/// <reference path="../pb_data/types.d.ts" />
/**
 * users.protectMyExpenses（布尔，默认 false：保护自己创建的账单不被他人改删）
 * 收编自 scripts/add-protect-my-expenses.mjs
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    let exists = false
    try {
      const field = users.fields.getByName('protectMyExpenses')
      exists = !!(field && String(field.name || '') === 'protectMyExpenses')
    } catch (_) {
      exists = false
    }
    if (exists) return
    users.fields.add(
      new BoolField({
        name: 'protectMyExpenses',
        required: false,
      }),
    )
    app.save(users)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    try {
      const field = users.fields.getByName('protectMyExpenses')
      users.fields.removeById(field.id)
      app.save(users)
    } catch (_) {
      // 已不存在
    }
  },
)
