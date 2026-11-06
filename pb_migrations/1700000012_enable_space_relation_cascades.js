/// <reference path="../pb_data/types.d.ts" />
/**
 * 打开账本相关关系的 cascadeDelete（仅 Schema，不含孤儿数据清理）
 * 覆盖：trips.space、expenses.space、expenses.trip、space_members.space
 * 收编自 scripts/enable-space-cascade-delete.mjs 的 Schema 部分
 * 孤儿行程回填/删除仍用该运维脚本，勿在迁移中跑。
 */
function ensureCascade(collection, fieldName, relatedCollectionId) {
  try {
    const field = collection.fields.getByName(fieldName)
    if (field.type === 'relation' && field.cascadeDelete !== true) {
      field.cascadeDelete = true
      return true
    }
    return false
  } catch (_) {
    if (!relatedCollectionId) return false
    collection.fields.add(
      new RelationField({
        name: fieldName,
        required: false,
        collectionId: relatedCollectionId,
        cascadeDelete: true,
        maxSelect: 1,
        minSelect: 0,
      }),
    )
    return true
  }
}

migrate(
  (app) => {
    const spaces = app.findCollectionByNameOrId('spaces')
    const trips = app.findCollectionByNameOrId('trips')
    const expenses = app.findCollectionByNameOrId('expenses')
    const spaceMembers = app.findCollectionByNameOrId('space_members')

    if (ensureCascade(trips, 'space', spaces.id)) app.save(trips)

    let expensesChanged = false
    expensesChanged = ensureCascade(expenses, 'space', spaces.id) || expensesChanged
    expensesChanged = ensureCascade(expenses, 'trip', trips.id) || expensesChanged
    if (expensesChanged) app.save(expenses)

    if (ensureCascade(spaceMembers, 'space', spaces.id)) app.save(spaceMembers)
  },
  (app) => {
    // down：关闭级联（不删除字段）
    const names = [
      ['trips', 'space'],
      ['expenses', 'space'],
      ['expenses', 'trip'],
      ['space_members', 'space'],
    ]
    for (const [colName, fieldName] of names) {
      try {
        const collection = app.findCollectionByNameOrId(colName)
        const field = collection.fields.getByName(fieldName)
        if (field.type === 'relation' && field.cascadeDelete === true) {
          field.cascadeDelete = false
          app.save(collection)
        }
      } catch (_) {
        // 跳过
      }
    }
  },
)
