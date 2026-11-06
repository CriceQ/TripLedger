import ActionSheet from '@/components/ui/ActionSheet'
import {
  FileDownIcon,
  PencilIcon,
  ShareIcon,
  TrashIcon,
} from '@/components/layout/icons'
import { splitTripName } from '@/utils/tripCover'

type TripCoverMenuSheetProps = {
  tripName: string | null
  onClose: () => void
  onEdit: () => void
  onShare: () => void
  onExport: () => void
  onDelete: () => void
}

/** 行程卡「…」/ 长按菜单：编辑、分享海报、导出、删除。纯线框 SVG，无 Emoji。 */
export default function TripCoverMenuSheet({
  tripName,
  onClose,
  onEdit,
  onShare,
  onExport,
  onDelete,
}: TripCoverMenuSheetProps) {
  return (
    <ActionSheet
      open={Boolean(tripName)}
      title={tripName ? splitTripName(tripName).city : undefined}
      onClose={onClose}
      actions={[
        {
          label: '编辑行程',
          icon: <PencilIcon />,
          onClick: onEdit,
        },
        {
          label: '分享海报',
          icon: <ShareIcon />,
          onClick: onShare,
        },
        {
          label: '导出账单',
          icon: <FileDownIcon />,
          onClick: onExport,
        },
        {
          label: '删除行程',
          icon: <TrashIcon />,
          danger: true,
          onClick: onDelete,
        },
      ]}
    />
  )
}
