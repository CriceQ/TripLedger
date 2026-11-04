import { useCurrentSpace } from '@/hooks/useCurrentSpace'

/**
 * 记一笔顶栏上的当前账本名。名字来自 CurrentSpaceProvider，不在这里请求。
 */
export function CurrentSpaceHint() {
  const { currentSpaceLabel } = useCurrentSpace()
  return (
    <p className="text-[11px] font-light tracking-wide text-[#b0b8c4]">
      当前账本：{currentSpaceLabel}
    </p>
  )
}
