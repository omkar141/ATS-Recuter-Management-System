function apiUnavailable() {
  return Response.json(
    {
      message: "The ATS API is not configured for this deployment. Set API_URL to the HTTPS URL of the deployed StaffFlow Express API.",
    },
    { status: 503 },
  );
}

export const GET = apiUnavailable;
export const POST = apiUnavailable;
export const PUT = apiUnavailable;
export const PATCH = apiUnavailable;
export const DELETE = apiUnavailable;
