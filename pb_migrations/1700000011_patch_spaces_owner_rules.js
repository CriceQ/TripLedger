/// <reference path="../pb_data/types.d.ts" />
/**
 * spaces update/delete 仅限 owner
 * 收编自 scripts/patch-spaces-owner-rules.mjs / enable-space-owner-and-leave-rules.mjs
 */
const OWNER_RULE = '@request.auth.id = owner'

migrate(
  (app) => {
    const spaces = app.findCollectionByNameOrId('spaces')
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
