/// <reference path="../pb_data/types.d.ts" />
/**
 * spaces.owner → users（选填关系，不级联删用户）
 * 收编自 scripts/enable-space-owner-and-leave-rules.mjs / patch-space-owner-and-delete-rule.mjs
 * 注意：历史数据的 owner 回填仍用运维脚本，不在迁移里批量写业务数据。
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    const spaces = app.findCollectionByNameOrId('spaces')
    try {
      spaces.fields.getByName('owner')
      return
    } catch (_) {
      // 字段不存在，继续添加
    }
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
  },
  (app) => {
    const spaces = app.findCollectionByNameOrId('spaces')
    try {
      const field = spaces.fields.getByName('owner')
      spaces.fields.removeById(field.id)
      app.save(spaces)
    } catch (_) {
      // 已不存在
    }
  },
)
