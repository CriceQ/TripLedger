/// <reference path="../pb_data/types.d.ts" />
/**
 * 创建 expense_logs（账单修改审计）；已存在则补齐字段与规则
 * 收编自 scripts/add-expense-logs.mjs
 */
const MEMBER_VIA_EXPENSE =
  'expense.space.space_members_via_space.user ?= @request.auth.id'
const CREATE_RULE = `${MEMBER_VIA_EXPENSE} && user = @request.auth.id`

migrate(
  (app) => {
    const expenses = app.findCollectionByNameOrId('expenses')
    const users = app.findCollectionByNameOrId('users')

    let existing = null
    try {
      existing = app.findCollectionByNameOrId('expense_logs')
    } catch (_) {
      existing = null
    }

    if (!existing) {
      const collection = new Collection({
        name: 'expense_logs',
        type: 'base',
        listRule: MEMBER_VIA_EXPENSE,
        viewRule: MEMBER_VIA_EXPENSE,
        createRule: CREATE_RULE,
        updateRule: null,
        deleteRule: MEMBER_VIA_EXPENSE,
        fields: [
          {
            name: 'expense',
            type: 'relation',
            required: true,
            collectionId: expenses.id,
            cascadeDelete: true,
            maxSelect: 1,
            minSelect: 0,
          },
          {
            name: 'action',
            type: 'text',
            required: true,
            max: 32,
          },
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: users.id,
            cascadeDelete: false,
            maxSelect: 1,
            minSelect: 0,
          },
          {
            name: 'details',
            type: 'json',
            required: false,
            maxSize: 2000000,
          },
          {
            name: 'created',
            type: 'autodate',
            onCreate: true,
            onUpdate: false,
          },
          {
            name: 'updated',
            type: 'autodate',
            onCreate: true,
            onUpdate: true,
          },
        ],
      })
      app.save(collection)
      return
    }

    // 已存在：确保 expense 级联 + 规则正确
    try {
      const expenseField = existing.fields.getByName('expense')
      if (expenseField && expenseField.cascadeDelete !== true) {
        expenseField.cascadeDelete = true
      }
    } catch (_) {
      existing.fields.add(
        new RelationField({
          name: 'expense',
          required: true,
          collectionId: expenses.id,
          cascadeDelete: true,
          maxSelect: 1,
          minSelect: 0,
        }),
      )
    }

    existing.listRule = MEMBER_VIA_EXPENSE
    existing.viewRule = MEMBER_VIA_EXPENSE
    existing.createRule = CREATE_RULE
    existing.updateRule = null
    existing.deleteRule = MEMBER_VIA_EXPENSE
    app.save(existing)
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('expense_logs')
      app.delete(collection)
    } catch (_) {
      // 已不存在
    }
  },
)
