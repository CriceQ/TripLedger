/// <reference path="../pb_data/types.d.ts" />
/**
 * trips.fxRates（选填 JSON，行程专属汇率：1 外币 = N 基准币）
 * 收编自 scripts/add-trip-fx-rates.mjs
 */
migrate(
  (app) => {
    const trips = app.findCollectionByNameOrId('trips')
    let exists = false
    try {
      const field = trips.fields.getByName('fxRates')
      exists = !!(field && String(field.name || '') === 'fxRates')
    } catch (_) {
      exists = false
    }
    if (exists) return
    trips.fields.add(
      new JSONField({
        name: 'fxRates',
        required: false,
      }),
    )
    app.save(trips)
  },
  (app) => {
    const trips = app.findCollectionByNameOrId('trips')
    try {
      const field = trips.fields.getByName('fxRates')
      trips.fields.removeById(field.id)
      app.save(trips)
    } catch (_) {
      // 已不存在
    }
  },
)
