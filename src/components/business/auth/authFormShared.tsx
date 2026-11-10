/**
 * @file 登录 / 注册共用表单控件
 * @description 浅底圆角输入、密码显隐、主按钮 Loading、灰色服务器入口。
 */
import { useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'
import {
  EyeOffIcon,
  EyeOpenIcon,
  ServerIcon,
  SpinnerIcon,
} from '@/components/business/auth/authIcons'

export const authFieldClass =
  'w-full min-w-0 rounded-xl border border-line bg-paper px-3.5 py-3 text-sm font-light text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-mute focus:border-ink focus:bg-white'

const eyeBtn =
  'absolute right-2.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-mute transition-opacity active:opacity-60'

type AuthFieldProps = {
  label: string
  children: ReactNode
}

export function AuthField({ label, children }: AuthFieldProps) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-light text-mute-warm">{label}</span>
      {children}
    </label>
  )
}

type AuthTextInputProps = InputHTMLAttributes<HTMLInputElement> & {
  inputRef?: Ref<HTMLInputElement>
}

export function AuthTextInput({ inputRef, className = '', ...rest }: AuthTextInputProps) {
  return <input ref={inputRef} className={`${authFieldClass} ${className}`.trim()} {...rest} />
}

type AuthPasswordInputProps = Omit<AuthTextInputProps, 'type'>

export function AuthPasswordInput({
  inputRef,
  className = '',
  disabled,
  ...rest
}: AuthPasswordInputProps) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <input
        ref={inputRef}
        className={`${authFieldClass} pr-11 ${className}`.trim()}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        {...rest}
      />
      <button
        type="button"
        className={eyeBtn}
        aria-label={visible ? '隐藏密码' : '显示密码'}
        tabIndex={-1}
        disabled={disabled}
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <EyeOffIcon /> : <EyeOpenIcon />}
      </button>
    </div>
  )
}

type AuthSubmitButtonProps = {
  busy: boolean
  /** 登录/注册 API 已成功，等待淡入主界面 */
  succeeded?: boolean
  idleLabel: string
  busyLabel: string
  successLabel?: string
}

export function AuthSubmitButton({
  busy,
  succeeded = false,
  idleLabel,
  busyLabel,
  successLabel = '登录成功...',
}: AuthSubmitButtonProps) {
  const locked = busy || succeeded
  return (
    <button
      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ink to-[#3b4252] px-5 text-sm font-light text-white transition-[transform,opacity] duration-150 active:scale-[0.98] active:opacity-80 disabled:opacity-60"
      type="submit"
      disabled={locked}
    >
      {succeeded ? (
        <span>{successLabel}</span>
      ) : busy ? (
        <>
          <SpinnerIcon />
          <span>{busyLabel}</span>
        </>
      ) : (
        idleLabel
      )}
    </button>
  )
}

type AuthSwitchLinkProps = {
  prefix: string
  action: string
  disabled?: boolean
  onClick: () => void
}

export function AuthSwitchLink({ prefix, action, disabled, onClick }: AuthSwitchLinkProps) {
  return (
    <button
      className="min-h-10 w-full text-sm font-light text-ink-soft transition-opacity active:opacity-70 disabled:opacity-50"
      type="button"
      disabled={disabled}
      onClick={onClick}
    >
      {prefix}
      <span className="font-medium text-ink">{action}</span>
    </button>
  )
}

type AuthServerLinkProps = {
  disabled?: boolean
  onClick: () => void
}

export function AuthServerLink({ disabled, onClick }: AuthServerLinkProps) {
  return (
    <button
      className="flex min-h-9 w-full items-center justify-center gap-1.5 text-[11px] font-light text-mute transition-opacity active:opacity-70 disabled:opacity-50"
      type="button"
      disabled={disabled}
      onClick={onClick}
    >
      <ServerIcon />
      配置服务器地址
    </button>
  )
}

type AuthShellProps = {
  subtitle: string
  notice?: ReactNode
  children: ReactNode
  /** 注册页略靠上，给四栏留键盘空间 */
  compact?: boolean
}

export function AuthShell({ subtitle, notice, children, compact = false }: AuthShellProps) {
  return (
    <div
      className={`mx-auto flex min-h-screen max-w-lg flex-col bg-canvas px-6 text-ink ${
        compact ? 'justify-start pt-[12vh] pb-8' : 'justify-start pt-[16vh] pb-8'
      }`}
    >
      <h1 className="text-center text-2xl font-extralight tracking-wide">拾旅</h1>
      <p className="mt-2 text-center text-sm font-light text-mute-warm">{subtitle}</p>
      {notice}
      <div className="mt-6 rounded-2xl border border-hairline/40/90 bg-white/80 p-5 shadow-paper transition-[transform,box-shadow] duration-300 ease-out focus-within:scale-[1.01] focus-within:shadow-[0_10px_28px_rgba(55,53,47,0.08)]">
        {children}
      </div>
    </div>
  )
}
