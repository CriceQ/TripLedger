import ActionSheet from '@/components/ui/ActionSheet'
import { splitTripName } from '@/utils/tripCover'

type TripCoverMenuSheetProps = {
  tripName: string | null
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
}

/** 长按封面后的操作菜单：编辑行程或删除行程。 */
export default function TripCoverMenuSheet({
  tripName,
  onClose,
  onEdit,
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
          onClick: () => {
            onEdit()
          },
        },
        {
          label: '删除行程',
          danger: true,
          onClick: () => {
            onDelete()
          },
        },
      ]}
    />
  )
}
