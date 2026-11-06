/// <reference path="../pb_data/types.d.ts" />
/**
 * 空库一键引导：开放 users 注册，并创建 expenses / trips / spaces / space_members。
 * 后续 170000000x 迁移在此基础上幂等补字段与规则。
 * 已有集合则跳过创建（兼容旧库首次挂上本迁移）。
 */
const AUTH = '@request.auth.id != ""'

function hasCollection(app, name) {
  try {
    app.findCollectionByNameOrId(name)
    return true
  } catch (_) {
    return false
  }
}

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    // 空 createRule = 允许自助注册
    users.createRule = ''
    users.listRule = 'id = @request.auth.id'
    users.viewRule = 'id = @request.auth.id'
    users.updateRule = 'id = @request.auth.id'
    users.deleteRule = 'id = @request.auth.id'
    app.save(users)

    if (!hasCollection(app, 'expenses')) {
      app.save(
        new Collection({
          name: 'expenses',
          type: 'base',
          listRule: AUTH,
          viewRule: AUTH,
          createRule: AUTH,
          updateRule: AUTH,
          deleteRule: AUTH,
          fields: [
            { name: 'date', type: 'text', required: true },
            { name: 'time', type: 'text', required: false },
            { name: 'location', type: 'text', required: false },
            { name: 'category', type: 'text', required: true },
            { name: 'item', type: 'text', required: true },
            { name: 'amount', type: 'number', required: true, min: 0 },
            { name: 'currency', type: 'text', required: true },
            { name: 'paymentMethod', type: 'text', required: false },
            { name: 'receipt', type: 'text', required: false },
            { name: 'note', type: 'text', required: false },
            { name: 'tripName', type: 'text', required: true },
          ],
        }),
      )
    }

    if (!hasCollection(app, 'trips')) {
      app.save(
        new Collection({
          name: 'trips',
          type: 'base',
          listRule: AUTH,
          viewRule: AUTH,
          createRule: AUTH,
          updateRule: AUTH,
          deleteRule: AUTH,
          fields: [{ name: 'name', type: 'text', required: true, unique: true }],
        }),
      )
    }

    if (!hasCollection(app, 'spaces')) {
      app.save(
        new Collection({
          name: 'spaces',
          type: 'base',
          listRule: AUTH,
          viewRule: AUTH,
          createRule: AUTH,
          updateRule: AUTH,
          deleteRule: AUTH,
          fields: [{ name: 'name', type: 'text', required: true }],
        }),
      )
    }

    const spaces = app.findCollectionByNameOrId('spaces')
    const trips = app.findCollectionByNameOrId('trips')
    const expenses = app.findCollectionByNameOrId('expenses')

    if (!hasCollection(app, 'space_members')) {
      app.save(
        new Collection({
          name: 'space_members',
          type: 'base',
          listRule: AUTH,
          viewRule: AUTH,
          createRule: AUTH,
          updateRule: AUTH,
          deleteRule: AUTH,
          fields: [
            {
              name: 'space',
              type: 'relation',
              required: true,
              collectionId: spaces.id,
              cascadeDelete: true,
              maxSelect: 1,
              minSelect: 0,
            },
            {
              name: 'user',
              type: 'relation',
              required: true,
              collectionId: users.id,
              cascadeDelete: true,
              maxSelect: 1,
              minSelect: 0,
            },
            { name: 'invite_code', type: 'text', required: false },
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
        }),
      )
    }

    // 只挂 space 字段，成员规则见下一份迁移（须等本迁移提交后反向关系才可解析）
    const ensureSpaceField = (collection) => {
      try {
        collection.fields.getByName('space')
      } catch (_) {
        collection.fields.add(
          new RelationField({
            name: 'space',
            required: false,
            collectionId: spaces.id,
            cascadeDelete: true,
            maxSelect: 1,
            minSelect: 0,
          }),
        )
        app.save(collection)
      }
    }
    ensureSpaceField(expenses)
    ensureSpaceField(trips)
  },
  (app) => {
    // down：不删业务集合，避免误伤已有数据
    void app
  },
)
