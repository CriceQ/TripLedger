/// <reference path="../pb_data/types.d.ts" />
/**
 * users list/view：本人或同账本成员可见（成员列表 expand:user）
 * 收编自 scripts/patch-users-view-rule.mjs / patch-space-member-rules.mjs
 */
const CO_MEMBER_VIEW =
  'id = @request.auth.id || (@collection.space_members.user ?= id && @collection.space_members:auth.user ?= @request.auth.id && @collection.space_members.space ?= @collection.space_members:auth.space)'

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    users.listRule = CO_MEMBER_VIEW
    users.viewRule = CO_MEMBER_VIEW
    app.save(users)
  },
  (app) => {
    // 回退到「仅本人」——与常见 auth 集合默认一致
    const users = app.findCollectionByNameOrId('users')
    users.listRule = 'id = @request.auth.id'
    users.viewRule = 'id = @request.auth.id'
    app.save(users)
  },
)
