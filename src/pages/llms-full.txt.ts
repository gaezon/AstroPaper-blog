import { createLlmsDiscoveryResponse } from "@/utils/i18n-api";

export async function GET() {
  return createLlmsDiscoveryResponse("llms-full");
}
