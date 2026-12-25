import type { Static } from "typebox";
import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { adminErrors, adminSecurity, id, pageQuery, publicErrors } from "../articles/contract.mjs";
import { pagination } from "../articles/service.mjs";
import { AuthHttpError, trustedOriginHeaders } from "../auth/contract.mjs";
import type { Database } from "../database.mjs";
import { isPublicWebUrl } from "../public-web-url.mjs";

const tags = ["Friends"];
const text = (maxLength: number) => Type.String({ minLength: 1, maxLength, pattern: "\\S" });
const body = Type.Object({
  name: text(120), url: text(2048), description: text(500), avatar: text(2048),
}, { additionalProperties: false });
const friend = Type.Object({ id, ...body.properties });
const params = Type.Object({ id });

function fields(input: Static<typeof body>) {
  const url = input.url.trim();
  const avatar = input.avatar.trim();
  if (url.startsWith("/") || !isPublicWebUrl(url, ["https:", "http:"])) {
    throw new AuthHttpError(400, "INVALID_FRIEND_URL", "Use an absolute HTTP(S) URL without credentials.");
  }
  if (!isPublicWebUrl(avatar)) {
    throw new AuthHttpError(400, "INVALID_IMAGE_URL", "Use a same-origin path or an HTTPS URL without credentials.");
  }
  return { name: input.name.trim(), description: input.description.trim(), url, avatar };
}

export function registerPublicFriendRoutes(app: FastifyInstance, database: Database) {
  app.withTypeProvider<TypeBoxTypeProvider>().get("/friends", {
    schema: {
      tags, summary: "List friend links", querystring: pageQuery,
      response: {
        200: Type.Object({ items: Type.Array(friend), page: Type.Integer(), limit: Type.Integer(), total: Type.Integer() }),
        ...publicErrors,
      },
    },
  }, async ({ query }) => {
    const { page, limit, take, skip } = pagination(query);
    const [items, total] = await database.$transaction([
      database.friendLink.findMany({ take, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
      database.friendLink.count(),
    ], { isolationLevel: "RepeatableRead" });
    return { items, page, limit, total };
  });
}

export function registerAdminFriendRoutes(app: FastifyInstance, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  const admin = { tags, security: adminSecurity, headers: trustedOriginHeaders };
  server.post("/friends", {
    bodyLimit: 32768,
    schema: { ...admin, summary: "Create a friend link", body, response: { 201: friend, ...adminErrors } },
  }, async ({ body }, reply) => {
    const item = await database.friendLink.create({ data: fields(body) });
    return reply.code(201).send(item);
  });

  server.put("/friends/:id", {
    bodyLimit: 32768,
    schema: { ...admin, summary: "Update a friend link", params, body, response: { 200: friend, ...adminErrors } },
  }, async ({ params, body }) => database.friendLink.update({ where: params, data: fields(body) }));

  server.delete("/friends/:id", {
    schema: { ...admin, summary: "Delete a friend link", params, response: { 204: Type.Null(), ...adminErrors } },
  }, async ({ params }, reply) => {
    await database.friendLink.delete({ where: params });
    return reply.code(204).send(null);
  });
}
