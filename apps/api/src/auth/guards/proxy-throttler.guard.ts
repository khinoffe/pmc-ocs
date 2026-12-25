import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import { extractClientIp, type ClientIpRequestLike } from "../security/proxy";

@Injectable()
export class ProxyThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    return extractClientIp(req as ClientIpRequestLike);
  }
}
