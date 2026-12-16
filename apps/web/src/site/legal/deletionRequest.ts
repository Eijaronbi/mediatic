export interface DeletionRequestPayload {
  email: string;
  scope: "account" | "meta_data" | "all";
  details?: string;
  website?: string;
}

export interface DeletionRequestResult {
  received: boolean;
  requestId: string | null;
  receivedAt?: string;
  message: string;
}

export interface DeletionRequestStatus {
  status: string;
  createdAt: string;
  updatedAt: string;
}

export class DeletionRequestError extends Error {}

/**
 * Sends a deletion request to the Mediatic API.
 *
 * The request is deliberately open: a person who wants their information
 * removed should not need an account to ask for it.
 */
export async function submitDeletionRequest(
  apiBaseUrl: string,
  payload: DeletionRequestPayload,
): Promise<DeletionRequestResult> {
  const response = await fetch(`${apiBaseUrl.replace(/\/$/, "")}/v1/deletion-requests`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new DeletionRequestError(
      "We could not send your request. Please try again, or email us and we will do it for you.",
    );
  }

  return (await response.json()) as DeletionRequestResult;
}

/**
 * Reads the state of a deletion request.
 *
 * The reference number and the email address on the request are both needed,
 * so the endpoint cannot be used to look at somebody else's request.
 */
export async function readDeletionRequestStatus(
  apiBaseUrl: string,
  email: string,
  requestId: string,
): Promise<DeletionRequestStatus> {
  const query = new URLSearchParams({ email, requestId });
  const response = await fetch(
    `${apiBaseUrl.replace(/\/$/, "")}/v1/deletion-requests/status?${query.toString()}`,
    { method: "GET" },
  );

  if (!response.ok) {
    throw new DeletionRequestError("We could not find that request. Check the details and try again.");
  }

  return (await response.json()) as DeletionRequestStatus;
}
