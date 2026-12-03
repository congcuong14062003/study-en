"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { refundStatusLabels, type AdminTransferRefund, type TransferOrder, type TransferRefund } from "@/lib/billing";
import { api, formatNumber } from "@/lib/utils";

export function PaymentPolicy() {
  return (
    <details className="payment-warning">
      <summary>Chính sách đối soát và hoàn khoản chuyển thừa</summary>
      <ul>
        <li>Chuyển thiếu tiền. Gửi yêu cầu đối soát cho đơn hiện tại. Sau khi admin xác nhận khoản đã nhận, dùng QR mới trong chi tiết đơn để chuyển phần còn thiếu.</li>
        <li>Chuyển thừa tiền. Admin đối chiếu sao kê và xác nhận phần thừa. Sau đó, cung cấp tài khoản đã dùng để chuyển tiền trong chi tiết giao dịch để nhận hoàn phần chênh lệch.</li>
        <li>Admin kiểm tra tài khoản và thực hiện chuyển hoàn qua ngân hàng. Bạn có thể theo dõi trạng thái tại Lịch sử giao dịch. Form chỉ yêu cầu tên ngân hàng, tên chủ tài khoản và số tài khoản.</li>
      </ul>
    </details>
  );
}

function RefundSummary({ refund }: { refund: TransferRefund }) {
  return (
    <>
      <div className="transfer-heading">
        <strong>Hoàn khoản chuyển thừa · {formatNumber(refund.amount)}₫</strong>
        <Badge>{refundStatusLabels[refund.status]}</Badge>
      </div>
      <p className="field-help">Ghi nhận lúc {new Date(refund.createdAt).toLocaleString("vi-VN")}</p>
      {refund.accountLast4 && <p>Nhận hoàn qua {refund.bankName} · ••••{refund.accountLast4}</p>}
      {refund.refundedAt && <p>Hoàn lúc {new Date(refund.refundedAt).toLocaleString("vi-VN")}</p>}
      {refund.reviewNote && <p className="payment-warning">{refund.reviewNote}</p>}
    </>
  );
}

function RefundRecipientForm({ orderId, refund, onChange }: { orderId: string; refund: TransferRefund; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api(`/billing/orders/${orderId}/refunds/${refund.id}`, {
        method: "POST",
        body: JSON.stringify({
          bankName: fields.get("bankName"),
          accountName: fields.get("accountName"),
          accountNumber: fields.get("accountNumber"),
          confirmedOwner: fields.has("confirmedOwner"),
        }),
      });
      setSubmitted(true);
      toast.success("Đã gửi tài khoản nhận hoàn.");
      onChange();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (submitted) return <p className="success-message" role="status">Đã gửi thông tin nhận hoàn cho admin.</p>;
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>Tài khoản nhận hoàn</legend>
        <p className="field-help">Nhập tài khoản đã dùng để chuyển tiền cho đơn này. Chỉ người phụ trách đối soát được xem đầy đủ thông tin để xử lý khoản hoàn.</p>
        <div className="payment-fields">
          <label>Ngân hàng<input name="bankName" minLength={2} maxLength={120} required /></label>
          <label>Tên chủ tài khoản<input name="accountName" minLength={2} maxLength={150} required /></label>
          <label>Số tài khoản<input name="accountNumber" minLength={4} maxLength={40} autoComplete="off" spellCheck={false} required /></label>
        </div>
        <label className="payment-check"><input type="checkbox" name="confirmedOwner" required /> Đây là tài khoản đã chuyển tiền cho đơn này.</label>
        <Button type="submit">{busy ? "Đang gửi…" : "Gửi thông tin nhận hoàn"}</Button>
      </fieldset>
      {error && <p className="error-message" role="alert">{error}</p>}
    </form>
  );
}

export function LearnerRefunds({ order, onChange }: { order: TransferOrder; onChange: () => void }) {
  return order.refunds?.map((refund) => (
    <section className="payment-report" key={refund.id}>
      <RefundSummary refund={refund} />
      {refund.status === "awaiting_details" && <RefundRecipientForm orderId={order.id} refund={refund} onChange={onChange} />}
    </section>
  ));
}

export function AdminRefund({ refund, adminId, onChange }: { refund: AdminTransferRefund; adminId: string; onChange: () => void }) {
  const [requestingDetails, setRequestingDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = refund.status === "ready";
  const assigned = refund.status === "processing" && refund.processingBy === adminId;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const body = requestingDetails
      ? { action: "request_details", note: fields.get("reason"), confirmedNotSent: fields.has("confirmed") }
      : ready
        ? { action: "start", confirmedRecipient: fields.has("confirmed") }
        : { action: "complete", refundReference: fields.get("reference"), amount: Number(fields.get("amount")), confirmedSent: fields.has("confirmed") };
    setBusy(true);
    setError("");
    try {
      await api(`/billing/admin/refunds/${refund.id}`, { method: "POST", body: JSON.stringify(body) });
      setRequestingDetails(false);
      onChange();
      toast.success(body.action === "complete" ? "Đã ghi nhận chuyển hoàn." : "Đã cập nhật khoản hoàn.");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="payment-review-form">
      <RefundSummary refund={refund} />
      {(ready || assigned) && refund.accountNumber && (
        <dl className="transfer-facts">
          <div><dt>Ngân hàng nhận hoàn</dt><dd>{refund.bankName}</dd></div>
          <div><dt>Chủ tài khoản nhận hoàn</dt><dd>{refund.accountName}</dd></div>
          <div><dt>Số tài khoản nhận hoàn</dt><dd>{refund.accountNumber}</dd></div>
        </dl>
      )}
      {refund.status === "processing" && !assigned && <p>Khoản hoàn đang được một admin khác xử lý.</p>}
      {refund.processingAt && refund.status === "processing" && <p className="field-help">Bắt đầu xử lý lúc {new Date(refund.processingAt).toLocaleString("vi-VN")}</p>}
      {refund.refundReference && <p>Mã giao dịch hoàn tiền · {refund.refundReference}</p>}
      {(ready || assigned) && (
        <form onSubmit={submit} key={`${refund.status}:${requestingDetails}`}>
          <fieldset disabled={busy}>
            {requestingDetails ? (
              <label>Lý do yêu cầu nhập lại<textarea name="reason" minLength={5} maxLength={1000} required /></label>
            ) : assigned ? (
              <div className="payment-fields">
                <label>Số tiền đã chuyển hoàn (VND)<input name="amount" type="number" min={1} step={1} required /></label>
                <label>Mã giao dịch hoàn tiền trên ngân hàng<input name="reference" minLength={3} maxLength={120} required /></label>
              </div>
            ) : null}
            <label className="payment-check">
              <input type="checkbox" name="confirmed" required />
              {requestingDetails ? "Tôi đã kiểm tra và chưa chuyển khoản hoàn này."
                : assigned ? "Tôi đã chuyển đúng khoản hoàn và kiểm tra giao dịch trên sao kê."
                  : "Tôi đã đối chiếu tài khoản nhận hoàn với người đã chuyển tiền."}
            </label>
            <div className="payment-actions">
              <Button type="submit">{busy ? "Đang lưu…" : requestingDetails ? "Gửi yêu cầu nhập lại" : assigned ? "Xác nhận đã chuyển hoàn" : "Bắt đầu xử lý"}</Button>
              <Button type="button" variant="outline" onClick={() => { setRequestingDetails((value) => !value); setError(""); }}>
                {requestingDetails ? "Quay lại" : "Yêu cầu nhập lại tài khoản"}
              </Button>
            </div>
          </fieldset>
        </form>
      )}
      {error && <p className="error-message" role="alert">{error}</p>}
    </section>
  );
}
