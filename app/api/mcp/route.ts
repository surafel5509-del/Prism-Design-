import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function createServer() {
  const server = new McpServer(
    { name: 'prism-design', version: '0.1.0' },
    { capabilities: { tools: {} } },
  );

  server.tool(
    'prism_get_capabilities',
    'Explain the Prism Design MCP integration and the operations currently available. This endpoint is intentionally public and does not access user accounts or saved projects.',
    {},
    async () => ({
      content: [{
        type: 'text',
        text: JSON.stringify({
          app: 'Prism Design',
          integration: 'MCP Streamable HTTP',
          authentication: 'Not configured',
          persistence: 'Disabled for MCP tools until account authentication is added',
          tools: ['prism_get_capabilities', 'prism_create_project_draft', 'prism_validate_project'],
          restrictions: [
            'No listing or reading of saved user projects',
            'No saving, updating, or deleting projects',
            'Drafts are returned to the caller and are not persisted',
          ],
        }, null, 2),
      }],
    }),
  );

  server.tool(
    'prism_create_project_draft',
    'Create a new, unsaved Prism Design project document. Returns a valid empty project draft for the caller to edit or import; it does not save anything to a user account.',
    {
      name: z.string().trim().min(1).max(120).describe('Project title'),
      width: z.number().int().min(64).max(7680).default(1920).describe('Canvas width in pixels'),
      height: z.number().int().min(64).max(7680).default(1080).describe('Canvas height in pixels'),
      duration: z.number().min(0.5).max(600).default(6).describe('Timeline duration in seconds'),
      fps: z.number().int().min(6).max(60).default(30).describe('Frames per second'),
      background: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#0b0b12').describe('Canvas background hex color'),
    },
    async ({ name, width, height, duration, fps, background }) => {
      const now = Date.now();
      const project = {
        id: `draft_${randomUUID()}`,
        name,
        width,
        height,
        fps,
        duration,
        background,
        layers: [],
        tags: [],
        createdAt: now,
        updatedAt: now,
        ownerId: null,
        version: 1,
      };
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            persisted: false,
            message: 'Draft created in this MCP response only. Import it into Prism Design to save it.',
            project,
          }, null, 2),
        }],
      };
    },
  );

  server.tool(
    'prism_validate_project',
    'Validate the basic structure and safe size limits of a Prism Design project document. Does not read or write saved projects.',
    {
      project: z.object({
        id: z.string().min(1).max(80),
        name: z.string().min(1).max(120),
        width: z.number().min(64).max(7680),
        height: z.number().min(64).max(7680),
        duration: z.number().min(0.5).max(600),
        layers: z.array(z.unknown()).max(400),
      }).passthrough().describe('Prism Design project document'),
    },
    async ({ project }) => ({
      content: [{
        type: 'text',
        text: JSON.stringify({
          valid: true,
          layerCount: project.layers.length,
          canvas: { width: project.width, height: project.height },
          message: 'Basic project structure is valid. Layer-specific rendering compatibility is not checked by this endpoint.',
        }, null, 2),
      }],
    }),
  );

  return server;
}

export async function POST(request: Request) {
  const server = createServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export async function GET() {
  return new Response('MCP endpoint accepts POST requests only.', { status: 405, headers: { Allow: 'POST' } });
}

export async function DELETE() {
  return new Response('MCP endpoint is stateless.', { status: 405, headers: { Allow: 'POST' } });
}