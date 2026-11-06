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
    // 不可仅靠 getByName 不抛错就 return：部分环境字段缺失时也不抛，会漏加 owner
    let hasOwner = false
    try {
      const field = spaces.fields.getByName('owner')
      hasOwner = !!(field && String(field.name || '') === 'owner')
    } catch (_) {
      hasOwner = false
    }
    if (hasOwner) return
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
