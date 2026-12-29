// Image viewer: one image full size in a Dialog (a sheet on a phone), opened by a question's thumbnail (chat/attachments.tsx).
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { useBackCloses } from "@/lib/back-closes"

function ImageViewer({
  image,
  onClose,
}: {
  image: { url: string; name: string } | null
  onClose: () => void
}) {
  useBackCloses(image !== null, onClose)
  return (
    <Dialog
      open={image !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent fit edge className="px-safe">
        <DialogTitle className="shrink-0 truncate px-5 pt-4 pb-3 text-base font-medium">
          {image?.name}
        </DialogTitle>
        {image && (
          <img
            src={image.url}
            alt={image.name}
            className="max-h-image-viewer min-h-0 w-full object-contain pb-safe"
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

export { ImageViewer }
