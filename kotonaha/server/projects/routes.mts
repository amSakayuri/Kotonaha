import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { Project } from "../../build/generated/prisma/client.mjs";
import type { ArticleLanguage } from "../../build/generated/prisma/enums.mjs";
import { adminErrors, adminSecurity, id, languageQuery, pageQuery, publicErrors } from "../articles/contract.mjs";
import { pagination } from "../articles/service.mjs";
import { AuthHttpError, trustedOriginHeaders } from "../auth/contract.mjs";
import type { Database } from "../database.mjs";
import { isPublicWebUrl } from "../public-web-url.mjs";

const imageUrl = Type.String({ minLength: 1, maxLength: 2048, pattern: "\\S" });
const projectDescription = Type.String({ minLength: 1, maxLength: 500, pattern: "\\S" });
const projectDescriptionEn = Type.Union([projectDescription, Type.Null()]);
const projectFields = {
  logoUrl: imageUrl,
  description: projectDescription,
  coverImageUrl: imageUrl,
};
const projectName = Type.Union([Type.String({ minLength: 1, maxLength: 120, pattern: "\\S" }), Type.Null()]);
const projectNames = Type.Object({ nameZh: projectName, nameEn: projectName }, { additionalProperties: false });
const projectBody = Type.Object({
  ...projectFields, nameZh: Type.Optional(projectName), nameEn: Type.Optional(projectName),
  descriptionEn: Type.Optional(projectDescriptionEn),
}, { additionalProperties: false });
const projectLink = Type.Union([Type.String({ minLength: 1, maxLength: 2048, pattern: "\\S" }), Type.Null()], {
  description: "Project destination address, or null when there is no link.",
});
const project = Type.Object({
  id, ...projectFields, ...projectNames.properties, descriptionEn: projectDescriptionEn, projectUrl: projectLink,
});
const publicProject = Type.Object({ ...project.properties, name: projectName });
const projectListQuery = Type.Object({ ...pageQuery.properties, ...languageQuery.properties }, { additionalProperties: false });
const projectParams = Type.Object({ id });
const projectSelect = {
  id: true, nameZh: true, nameEn: true, logoUrl: true, description: true, descriptionEn: true,
  coverImageUrl: true, projectUrl: true,
} as const;
const tags = ["Projects"];

type ProjectNames = { nameZh?: string | null; nameEn?: string | null };

function projectNameData({ nameZh, nameEn }: ProjectNames) {
  return { nameZh: nameZh?.trim() ?? nameZh, nameEn: nameEn?.trim() ?? nameEn };
}

function localizedProject(item: Pick<Project, keyof typeof projectSelect>, lang: ArticleLanguage = "zh") {
  const name = lang === "en" ? item.nameEn ?? item.nameZh : item.nameZh ?? item.nameEn;
  const description = lang === "en" ? item.descriptionEn ?? item.description : item.description;
  return { ...item, name, description };
}

function projectData(body: {
  logoUrl: string; description: string; descriptionEn?: string | null; coverImageUrl: string;
} & ProjectNames) {
  const logoUrl = body.logoUrl.trim();
  const coverImageUrl = body.coverImageUrl.trim();
  if (!isPublicWebUrl(logoUrl) || !isPublicWebUrl(coverImageUrl)) {
    throw new AuthHttpError(400, "INVALID_IMAGE_URL", "Project images must use a same-origin path or an HTTPS URL without credentials.");
  }
  return {
    logoUrl,
    coverImageUrl,
    description: body.description.trim(),
    descriptionEn: body.descriptionEn?.trim() ?? body.descriptionEn,
    ...projectNameData(body),
  };
}

export function registerPublicProjectRoutes(app: FastifyInstance, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  server.get("/projects", {
    schema: {
      tags, summary: "List public projects", querystring: projectListQuery,
      response: {
        200: Type.Object({ items: Type.Array(publicProject), page: Type.Integer(), limit: Type.Integer(), total: Type.Integer() }),
        ...publicErrors,
      },
    },
  }, async ({ query }) => {
    const { page, limit, take, skip } = pagination(query);
    const [items, total] = await database.$transaction([
      database.project.findMany({
        take, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: projectSelect,
      }),
      database.project.count(),
    ], { isolationLevel: "RepeatableRead" });
    return { items: items.map((item) => localizedProject(item, query.lang)), page, limit, total };
  });

  server.get("/projects/:id", {
    schema: {
      tags, summary: "Get a public project", params: projectParams, querystring: languageQuery,
      response: { 200: publicProject, ...publicErrors },
    },
  }, async ({ params, query }) => {
    const item = await database.project.findUnique({ where: { id: params.id }, select: projectSelect });
    if (!item) throw new AuthHttpError(404, "NOT_FOUND", "Project not found.");
    return localizedProject(item, query.lang);
  });
}

export function registerAdminProjectRoutes(app: FastifyInstance, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  const admin = { tags, security: adminSecurity, headers: trustedOriginHeaders };

  server.post("/projects", {
    bodyLimit: 32 * 1024,
    schema: { ...admin, summary: "Create a project", body: projectBody, response: { 201: project, ...adminErrors } },
  }, async ({ body }, reply) => {
    const item = await database.project.create({ data: projectData(body), select: projectSelect });
    return reply.code(201).send(item);
  });

  server.put("/projects/:id", {
    bodyLimit: 32 * 1024,
    schema: {
      ...admin, summary: "Update a project", params: projectParams, body: projectBody,
      response: { 200: project, ...adminErrors },
    },
  }, async ({ params, body }) => database.project.update({
    where: { id: params.id }, data: projectData(body), select: projectSelect,
  }));

  server.put("/projects/:id/name", {
    schema: {
      ...admin, summary: "Set the Chinese and English names of a project", params: projectParams,
      body: projectNames, response: { 200: project, ...adminErrors },
    },
  }, async ({ params, body }) => database.project.update({
    where: { id: params.id }, data: projectNameData(body), select: projectSelect,
  }));

  server.put("/projects/:id/link", {
    bodyLimit: 16 * 1024,
    schema: {
      ...admin, summary: "Set or remove a project's link", params: projectParams,
      body: Type.Object({ projectUrl: projectLink }, { additionalProperties: false }),
      response: { 200: project, ...adminErrors },
    },
  }, async ({ params, body }) => {
    const projectUrl = body.projectUrl?.trim() ?? null;
    if (projectUrl !== null && !isPublicWebUrl(projectUrl, ["http:", "https:"])) {
      throw new AuthHttpError(400, "INVALID_PROJECT_URL", "The project link must use a same-origin path or an HTTP(S) URL without credentials.");
    }
    return database.project.update({
      where: { id: params.id }, data: { projectUrl }, select: projectSelect,
    });
  });

  server.delete("/projects/:id", {
    schema: {
      ...admin, summary: "Remove a project", params: projectParams,
      response: { 204: Type.Null({ description: "Project removed." }), ...adminErrors },
    },
  }, async ({ params }, reply) => {
    await database.project.delete({ where: { id: params.id }, select: { id: true } });
    return reply.code(204).send(null);
  });
}
