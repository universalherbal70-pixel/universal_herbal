# Connect the transporter receipt form

The CRM imports new submissions into **Sales > Transporter Receipts** and **Finance > Transporter Receipts**. Both pages show the same record. Only the Google Form owner or an authorized editor can set up the form side. The respondent link cannot provide response access.

## One-time setup

1. Sign in as the owner and open the transporter form in **edit mode**. In the form's three-dot menu, open **Apps Script**. Use a script bound to this form.
2. Copy [Code.gs](./Code.gs) into the project and save. Preserve any existing scripts. If the project already defines `doPost` or `setup`, have its maintainer integrate these functions before deploying.
3. Select **setupWithHistory** to include submissions from the last 30 days on the initial connection, or **setup** for new responses only. Click **Run**. Review the requested Google permissions and authorize access to the intended form. The script verifies the published form ID and records a start time. Earlier responses imported with setupWithHistory also trigger alerts. Changing the start date after the first import does not reset the CRM cursor.
4. Select **Deploy > New deployment > Web app**. Execute as the deploying owner. The CRM needs anonymous network access to the script endpoint, which authenticates requests by signature. Use **Anyone** only if permitted by your organization. Keep the form, response sheet and Drive files private. If your organization disallows this deployment, stop here and use an approved Google integration instead.
5. Copy the **Deployment ID** from the deployment dialog. In **Project Settings > Script Properties**, copy the generated **key** privately. Anyone able to edit the project can access this key. Limit editors to trusted staff.
6. Sign in as an administrator. In **Finance > Transporter Receipts > Connect Google Form**, enter the deployment ID or web app URL and the private key. Click **Verify and connect**. The API verifies the web app before saving and starts polling immediately.
7. Both local migrations are applied. Other environments need the transporter receipts and transporter connection migrations. Keep the API encryption key stable. It uses TRANSPORTER_ENCRYPTION_KEY if provided and otherwise derives a key from JWT_SECRET. Rotating that key requires verifying the connection again. A saved connection takes precedence over the optional TRANSPORTER_SCRIPT_ID and TRANSPORTER_SYNC_KEY environment variables.
8. Open either inbox. Check for **Connected**. Submit a test with no personal information through the [transporter form](https://docs.google.com/forms/d/e/1FAIpQLSfsCYRknwgb5PHrdgLQR5aOMsrXGj7Dq99nR8EqJp--0s7lOQ/viewform). Allow about 90 seconds for the API and notification bell to refresh. Verify the proof and status with both teams. The inbox Refresh button reloads saved records. It does not force a Google poll.

## How review works

- The API checks the form once a minute while running. It imports original question titles, answers and file IDs. Drive links require separate permission. Share proof files only with authorized reviewers.
- The inbox recognizes numbered Supplier Name, Transporter Name, Receipt or LR number, Received date and Vehicle number questions. A received date is shown separately from the submission time and does not automatically verify delivery.
- A recognized question such as **Goods received?** with a Yes or No answer sets the reported status. Unknown wording stays **Needs review**. No submission changes sales order status, inventory, payment status or purchase GRNs.
- Both sales and admin accounts with in-app alerts enabled receive a notification. The first reviewer to confirm a result records a name and timestamp for both teams. Review only after checking the evidence. The decision is locked in the UI.
- Each Google response ID is imported once. Later edits to an existing response are not imported. Submit a new response for a correction.
- For a failed connection, check the deployment ID, key, authorization, API clock and Google execution history. When changing the script, update the existing deployment to a new version. To stop Google access, archive the deployment in Apps Script.

See Google's [web app guide](https://developers.google.com/apps-script/guides/web) and [Forms service reference](https://developers.google.com/apps-script/reference/forms/form).
