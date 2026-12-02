export const sourceUrl = 'https://93.184.216.34/openapi.json';
export const document = {
  openapi: '3.0.3', info: { title: 'Test API', version: '1.0.0' },
  servers: [{ url: 'https://93.184.216.34/api/v1' }],
  security: [{ bearerAuth: [] }],
  components: { parameters: { Id: { name: 'id', in: 'path', required: true, schema: { type: 'integer' } } }, responses: { Ok: { description: 'Success' } } },
  paths: { '/pets/{id}': {
    parameters: [{ $ref: '#/components/parameters/Id' }],
    get: { summary: 'Find pet', tags: ['pet'], security: [], parameters: [{ name: 'expand', in: 'query', schema: { type: 'string' } }], responses: { 200: { $ref: '#/components/responses/Ok' } } },
    delete: { summary: 'Delete pet', responses: { 204: { description: 'Deleted' } } },
  } },
};
export function configuration(operation) {
  return { name: 'Test monitor', sourceUrl, serverUrl: 'https://93.184.216.34/api/v1', operation, pathParameters: { id: '15' }, queryParameters: { expand: 'owner' }, intervalSeconds: 30, timeoutSeconds: 3, expectedStatus: '2xx' };
}
