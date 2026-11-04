/**
 * @file connect-main.tsx — 扫码连接页入口
 * @description
 * connect.html 的独立入口，只挂载扫码连接页，不加载主账本 App。
 * 单独成页是为了让连接流程有自己的文档标题和打包入口。
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import ConnectPage from './components/ConnectPage'
import './index.css'

// index.html / connect.html 都保证有 #root，非空断言对应这个约定。
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConnectPage />
  </StrictMode>,
)
