/**
 * @file 账本多选闸门（兼容再导出）
 * @description 实现已迁到 selectModeGate，此处只转发旧导出名。
 */
export {
  registerLedgerSelectCancel,
  registerSelectModeCancel,
  tryCancelLedgerSelect,
  tryCancelSelectMode,
} from '@/hooks/selectModeGate'
