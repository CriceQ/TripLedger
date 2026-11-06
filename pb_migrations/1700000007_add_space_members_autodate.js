/// <reference path="../pb_data/types.d.ts" />
/**
 * space_members 补齐 created / updated（autodate），便于按创建时间排序
 * 收编自 scripts/patch-space-member-rules.mjs（字段部分）
 */
migrate(
  (app) => {
    const members = app.findCollectionByNameOrId('space_members')
    let changed = false

    try {
      members.fields.getByName('created')
    } catch (_) {
      members.fields.add(
        new AutodateField({
          name: 'created',
          onCreate: true,
          onUpdate: false,
        }),
      )
      changed = true
    }

    try {
      members.fields.getByName('updated')
    } catch (_) {
      members.fields.add(
        new AutodateField({
          name: 'updated',
          onCreate: true,
          onUpdate: true,
        }),
      )
      changed = true
    }

    if (changed) app.save(members)
  },
  (app) => {
    const members = app.findCollectionByNameOrId('space_members')
    let changed = false
    for (const name of ['created', 'updated']) {
      try {
        const field = members.fields.getByName(name)
        members.fields.removeById(field.id)
        changed = true
      } catch (_) {
        // 已不存在
      }
    }
    if (changed) app.save(members)
  },
)
