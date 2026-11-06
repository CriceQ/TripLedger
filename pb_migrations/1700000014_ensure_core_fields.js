/// <reference path="../pb_data/types.d.ts" />
/**
 * 保险迁移：补齐可能因旧「getByName 不抛错就 return」漏加的核心字段。
 * 幂等：字段已存在则跳过。
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    const spaces = app.findCollectionByNameOrId('spaces')
    const members = app.findCollectionByNameOrId('space_members')
    const trips = app.findCollectionByNameOrId('trips')
    const expenses = app.findCollectionByNameOrId('expenses')

    function hasField(collection, name) {
      try {
        const field = collection.fields.getByName(name)
        return !!(field && String(field.name || '') === name)
      } catch (_) {
        return false
      }
    }

    // users.protectMyExpenses
    if (!hasField(users, 'protectMyExpenses')) {
      users.fields.add(
        new BoolField({
          name: 'protectMyExpenses',
          required: false,
        }),
      )
      app.save(users)
    }

    // spaces.owner
    if (!hasField(spaces, 'owner')) {
      spaces.fields.add(
        new RelationField({
          name: 'owner',
          required: false,
          collectionId: users.id,
          cascadeDelete: false,
          maxSelect: 1,
        }),
      )
      app.save(spaces)
    }

    // space_members.invite_expires（邀请码过期；旧库从未建过）
    if (!hasField(members, 'invite_expires')) {
      members.fields.add(
        new DateField({
          name: 'invite_expires',
          required: false,
        }),
      )
      app.save(members)
    }

    // trips.budget / fxRates
    let tripsChanged = false
    if (!hasField(trips, 'budget')) {
      trips.fields.add(
        new NumberField({
          name: 'budget',
          required: false,
        }),
      )
      tripsChanged = true
    }
    if (!hasField(trips, 'fxRates')) {
      trips.fields.add(
        new JSONField({
          name: 'fxRates',
          required: false,
          maxSize: 2000000,
        }),
      )
      tripsChanged = true
    }
    if (tripsChanged) app.save(trips)

    // expenses.createdBy / metadata
    let expensesChanged = false
    if (!hasField(expenses, 'createdBy')) {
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
      expensesChanged = true
    }
    if (!hasField(expenses, 'metadata')) {
      expenses.fields.add(
        new JSONField({
          name: 'metadata',
          required: false,
          maxSize: 2000000,
        }),
      )
      expensesChanged = true
    }
    if (expensesChanged) app.save(expenses)
  },
  (app) => {
    void app
  },
)
