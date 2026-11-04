/**
 * @description
 * 创建者角标：半透明白底小贴纸质感（bg-white/80 + 极细阴影）。
 * 自己/单字名只显示圆点；多字名再跟截断全名，省横向空间。
 * @param props.creator creatorLabel 的结果
 * @returns 创建者角标
 */
export default function CreatorBadge({
  creator,
}: {
  creator: { initial: string; name: string; isSelf: boolean }
}) {
  const sticker =
    'inline-flex shrink-0 items-center justify-center rounded-full bg-white/80 text-[10px] font-light leading-none text-[#9ca3af] shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.04]'

  if (creator.isSelf || creator.name === '我' || creator.name.length <= 1) {
    return (
      <span
        className={`${sticker} h-4 w-4`}
        title={creator.isSelf || creator.name === '我' ? '我' : creator.name}
      >
        {creator.isSelf || creator.name === '我' ? '我' : creator.initial}
      </span>
    )
  }

  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs font-light text-[#787774]">
      <span className={`${sticker} h-4 w-4`}>{creator.initial}</span>
      <span className="truncate whitespace-nowrap">{creator.name}</span>
    </span>
  )
}
