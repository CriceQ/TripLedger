export const CATEGORIES = ["交通", "住宿", "餐饮", "门票", "购物", "其他"] as const
export type Category = (typeof CATEGORIES)[number]

export const PAYMENT_METHODS = ["现金", "微信", "支付宝", "银行卡", "其他"] as const

export const CURRENCIES = ["CNY", "USD", "HKD", "JPY", "EUR"] as const

export type Expense = {
  id: string
  date: string
  time: string
  location: string
  tripName: string
  category: Category
  item: string
  amount: number
  currency: string
  paymentMethod: string
  receipt: string
  note: string
  /** PocketBase users id of the person who recorded this expense. */
  createdById: string
  /** Display name from expand.createdBy (may be empty without expand). */
  createdByName: string
  /** PocketBase autodate `created` (ISO), empty if missing. */
  created: string
  /** Local-only: waiting to upload after offline / failed save. */
  isPending?: boolean
}
