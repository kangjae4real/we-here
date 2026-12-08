import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Ip,
  Logger,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { CONFIG, type Config } from './config.js';
import { parseJsonBody } from './contract/index.js';
import { RESPONSES, schemaRef } from './contract/components.js';
import type { W } from './contract/index.js';
import { Db } from './db/db.js';
import { RateLimiter } from './http/rate-limit.js';

const KEEP_DAYS = 14;
const USER_AGENT_MAX = 300;

@Controller('client-errors')
export class ClientErrorsController {
  private readonly logger = new Logger('ClientError');

  constructor(
    private readonly db: Db,
    private readonly limits: RateLimiter,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  @ApiOperation({
    tags: ['system'],
    operationId: 'reportClientError',
    summary: '브라우저 오류 보고',
    description: `web이 처리하지 못한 오류(화면 오류, 처리 안 된 Promise, 이 API의 5xx·네트워크 실패)를 보낸다.
토큰 없이 받고, IP당 시간당 \`CLIENT_ERROR_LIMIT_PER_HOUR\`(기본 60)회까지다.
DB \`client_errors\`에 ${KEEP_DAYS}일 보관한다. 컨테이너 로그는 배포 때마다 사라지기 때문이다.`,
    security: [],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: schemaRef('ClientErrorReport'),
          example: {
            kind: 'api',
            message: 'POST /rooms/{roomId}/participants failed',
            path: '/r/Zk3uP1xQx0aN8sYbVb2c9w/join',
            requestId: '7c0e2b1d-5a8f-4e7a-9b1d-2f6c3e8a9d10',
            status: 502,
            code: 'internal_error',
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 202,
    description: '받음',
    content: {
      'application/json': { schema: schemaRef('ClientErrorReceived') },
    },
  })
  @ApiResponse({ status: 400, ...RESPONSES.ValidationFailed })
  @ApiResponse({ status: 429, ...RESPONSES.RateLimited })
  @ApiResponse({ status: 'default', ...RESPONSES.ServerError })
  @Post()
  @HttpCode(202)
  async reportClientError(
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string | undefined,
    @Body() body: unknown,
  ): Promise<W<'ClientErrorReceived'>> {
    this.limits.take('clientError', ip, this.config.clientErrorLimitPerHour);
    const r = parseJsonBody('reportClientError', body);
    const ua = userAgent?.slice(0, USER_AGENT_MAX) ?? null;
    this.logger.warn(
      `${r.kind} ${r.path} ${r.status ?? ''} ${r.code ?? ''} ${r.requestId ?? ''} ${r.message}`.replace(
        /\s+/g,
        ' ',
      ),
    );
    await this.db.q.exec(
      `WITH old AS (DELETE FROM client_errors WHERE created_at < now() - interval '${KEEP_DAYS} days')
       INSERT INTO client_errors (kind, message, stack, path, request_id, status, code, release, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        r.kind,
        r.message,
        r.stack ?? null,
        r.path,
        r.requestId ?? null,
        r.status ?? null,
        r.code ?? null,
        r.release ?? null,
        ua,
      ],
    );
    return { received: true };
  }
}
