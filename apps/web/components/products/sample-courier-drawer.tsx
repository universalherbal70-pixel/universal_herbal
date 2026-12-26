"use client";

import type { SampleRequest } from "@herbal/types";
import { CourierDrawer } from "@/components/orders/courier-drawer";
import { useToast } from "@/components/ui/toast";
import { updateSampleProgress } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { sampleNumber } from "@/lib/sample-requests";

export function SampleCourierDrawer({ sample, onClose, onDispatched }: {
  sample: SampleRequest;
  onClose: () => void;
  onDispatched: (saved: SampleRequest) => void;
}) {
  const { state } = useCrm();
  const { toast } = useToast();
  const number = sampleNumber(sample.number);
  return <CourierDrawer order={{
    number, customerName: sample.customerName,
    city: state.customers.find(customer => customer.id === sample.customerId)?.city ?? "",
    courierPartner: sample.courierPartner,
    items: [{ productId: sample.productId, name: sample.productName, quantity: sample.quantity }],
  }} onClose={onClose} dispatchSample={async courierPartner => {
    const saved = await updateSampleProgress(sample.id, { trialStatus: "Dispatched", courierPartner });
    toast({ title: "Sample shipped", description: number + " / " + courierPartner });
    onDispatched(saved);
  }} />;
}
