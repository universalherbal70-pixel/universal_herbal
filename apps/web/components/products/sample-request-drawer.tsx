"use client";

import { RecordFormDrawer, type RecordFormProps } from "@/components/ui/record-form-drawer";

export function SampleRequestDrawer({ addingProducts = false, orderTitle, editNumber, ...props }: RecordFormProps & {
  editNumber?: string;
  orderTitle?: string;
  addingProducts?: boolean;
}) {
  const titleText = editNumber ? "Edit Sample Request " + editNumber : orderTitle ?? (addingProducts ? "Add Sample Products" : "Create Sample Request");
  return <RecordFormDrawer {...props} titleText={titleText}
    existingText={addingProducts ? "Existing Sample Products" : "Existing Sample Requests"}
    submitLabel={editNumber ? "Save changes" : orderTitle ? "Submit for approval" : undefined}
    allowDraft={!!orderTitle} />;
}
