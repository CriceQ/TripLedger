/**
 * @file 弹窗关闭闸门（LIFO）
 * @description
 * CenterModal / ActionSheet 打开时注册 dismiss；系统返回键优先关最上层弹窗。
 */

type Entry = { id: number; dismiss: () => void }

let nextId = 1
let stack: Entry[] = []

/**
 * @description 注册一层可关闭弹窗；返回注销函数
 */
export function registerModalDismiss(dismiss: () => void): () => void {
  const id = nextId++
  stack = [...stack, { id, dismiss }]
  return () => {
    stack = stack.filter((entry) => entry.id !== id)
  }
}

/**
 * @description 关闭最上层弹窗
 * @returns true 表示当时有弹窗并已关闭
 */
export function tryDismissTopModal(): boolean {
  const top = stack[stack.length - 1]
  if (!top) return false
  top.dismiss()
  return true
}
