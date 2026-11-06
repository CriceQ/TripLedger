/// <reference path="../pb_data/types.d.ts" />
/**
 * space_members.deleteRule：只能删除自己的成员记录（退出账本）
 * 收编自 scripts/enable-space-owner-and-leave-rules.mjs / patch-space-owner-and-delete-rule.mjs
 */
migrate(
  (app) => {
    const members = app.findCollectionByNameOrId('space_members')
    members.deleteRule = 'user = @request.auth.id'
    app.save(members)
  },
  (app) => {
    // 回退为「同账本成员可删」（较宽，仅用于 migrate down）
    const members = app.findCollectionByNameOrId('space_members')
    members.deleteRule =
      'space.space_members_via_space.user ?= @request.auth.id'
    app.save(members)
  },
)
