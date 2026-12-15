const policyDialog = document.querySelector("#policy-dialog");
const acknowledgeButton = document.querySelector("#policy-acknowledge");
const openPolicyButton = document.querySelector("#open-policy-button");
const policyAcknowledgementKey = "edi-medibridge-policy-notice-acknowledged-v1";
let policyAcknowledged = false;

try {
  policyAcknowledged = localStorage.getItem(policyAcknowledgementKey) === "true";
} catch (error) {
  console.warn("The website notice preference could not be read; showing the notice.", error);
}

if (!policyAcknowledged) policyDialog.showModal();

policyDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
});

acknowledgeButton.addEventListener("click", () => {
  try {
    localStorage.setItem(policyAcknowledgementKey, "true");
  } catch (error) {
    console.warn("The website notice preference could not be saved.", error);
  }
  policyDialog.close();
});

openPolicyButton.addEventListener("click", () => {
  policyDialog.showModal();
});
