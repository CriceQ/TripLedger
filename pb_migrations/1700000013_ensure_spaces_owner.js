/// <reference path="../pb_data/types.d.ts" />
/**
 * 确保 spaces.owner 存在。
 * 旧迁移 1700000009 在「getByName 不抛错」时会误判已存在并跳过，
 * 导致 applied 已记录但字段仍缺失；客户端 expand=space.owner 会静默丢掉全部 expand，
 * 账本列表标题全部落成「未命名账本」。
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    const spaces = app.findCollectionByNameOrId('spaces')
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
    void app
  },
)
