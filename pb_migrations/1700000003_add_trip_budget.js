/// <reference path="../pb_data/types.d.ts" />
/**
 * trips.budget（选填数字，行程预算，min 0）
 * 收编自 scripts/add-trip-budget.mjs
 */
migrate(
  (app) => {
    const trips = app.findCollectionByNameOrId('trips')
    try {
      trips.fields.getByName('budget')
      return
    } catch (_) {
      // 字段不存在，继续添加
    }
    trips.fields.add(
      new NumberField({
        name: 'budget',
        required: false,
        min: 0,
      }),
    )
    app.save(trips)
  },
  (app) => {
    const trips = app.findCollectionByNameOrId('trips')
    try {
      const field = trips.fields.getByName('budget')
      trips.fields.removeById(field.id)
      app.save(trips)
    } catch (_) {
      // 已不存在
    }
  },
)
