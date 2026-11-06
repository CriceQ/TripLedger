/// <reference path="../pb_data/types.d.ts" />
/**
 * spaces update/delete 仅限 owner
 * 收编自 scripts/patch-spaces-owner-rules.mjs / enable-space-owner-and-leave-rules.mjs
 */
const OWNER_RULE = '@request.auth.id = owner'

migrate(
  (app) => {
    const spaces = app.findCollectionByNameOrId('spaces')
    // 若上一迁移未成功写入 owner，这里补齐，避免 updateRule 引用未知字段导致 serve 起不来
    try {
      spaces.fields.getByName('owner')
    } catch (_) {
      const users = app.findCollectionByNameOrId('users')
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
    spaces.updateRule = OWNER_RULE
    spaces.deleteRule = OWNER_RULE
    app.save(spaces)
  },
  (app) => {
    // 回退为「同账本成员可改删」（较宽，仅用于 migrate down）
    const MEMBER =
      'space_members_via_space.user ?= @request.auth.id'
    const spaces = app.findCollectionByNameOrId('spaces')
    spaces.updateRule = MEMBER
    spaces.deleteRule = MEMBER
    app.save(spaces)
  },
)
