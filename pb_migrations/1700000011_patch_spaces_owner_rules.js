/// <reference path="../pb_data/types.d.ts" />
/**
 * 确保 spaces.owner 字段存在。
 * update/delete = owner 规则在空库批量迁移时可能校验失败（字段尚未对规则引擎可见），
 * 改由 tripledger.sh 首次启动时用 Admin API 写入。
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    const spaces = app.findCollectionByNameOrId('spaces')
    let exists = false
    try {
      const field = spaces.fields.getByName('owner')
      exists = !!(field && String(field.name || '') === 'owner')
    } catch (_) {
      exists = false
    }
    if (exists) return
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
    // down：不删 owner，避免误伤已有数据
    void app
  },
)
