import { useEmailVerified } from '@/hooks/useEmailVerified'

export function VerifyBanner() {
  const verified = useEmailVerified()
  // 已验证就不渲染，避免顶栏和表单之间多出一块空白。
  if (verified) return null
  return (
    <p className="rounded-lg border border-[#e8d9a8]/70 bg-[#f7f1da]/80 px-3 py-2 text-sm font-light text-[#8a7a4a]">
      邮箱未验证，功能可能受限，请前往设置验证。
    </p>
  )
}

