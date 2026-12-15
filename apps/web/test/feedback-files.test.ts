/** docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md AC-7/AC-11: screenshots on ideas and reports. Needs TEST_DATABASE_URL (not run in the pure suite). */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { createIdea } from '@/lib/domain/ideas';
import { createIssue, adminGetIssue, myIssue } from '@/lib/domain/issues';
import { readFile } from '@/lib/domain/files';
import { person, imageFile, goodIdea, goodIssue } from './helpers/feedbackFixture';

let asha: Ctx, ravi: Ctx, admin: Ctx, otherTenant: Ctx;
beforeAll(async () => {
  asha = await person('files.asha'); ravi = await person('files.ravi'); admin = await person('files.admin', { admin: true });
  const t = await prisma.tenant.create({ data: { name: 'Files Other', slug: 'files-other', code: 'FILOTH', type: 'company', status: 'active' } });
  otherTenant = { ...asha, tenantId: t.id, tenantSlug: t.slug, tenantName: t.name };
});

describe('attaching screenshots', () => {
  it('attaches up to 3 of the author’s own images and tags them idea or issue', async () => {
    const files = await Promise.all([imageFile(asha), imageFile(asha), imageFile(asha)]);
    const { issue } = await createIssue(asha, goodIssue('Report with three screenshots', { fileIds: files.map(f => f.id) }));
    const tagged = await prisma.file.findMany({ where: { id: { in: files.map(f => f.id) } } });
    expect(tagged.every(f => f.entityType === 'issue' && f.entityId === issue.id)).toBe(true);
    expect((await myIssue(asha, issue.id)).issue.files).toHaveLength(3);
    expect((await adminGetIssue(admin, issue.id)).issue.files).toHaveLength(3);
  });
  it('refuses a fourth file, someone else’s file, a file from another institution, a non-image, an infected file and a file already used', async () => {
    const four = await Promise.all([1, 2, 3, 4].map(() => imageFile(asha)));
    await expect(createIdea(asha, goodIdea('Four screenshots idea', { fileIds: four.map(f => f.id) }))).rejects.toMatchObject({ status: 400 });
    await expect(createIdea(asha, goodIdea('Someone else file idea', { fileIds: [(await imageFile(ravi)).id] }))).rejects.toMatchObject({ status: 400 });
    await expect(createIdea(asha, goodIdea('Foreign institution file', { fileIds: [(await imageFile(asha, { tenantId: otherTenant.tenantId })).id] }))).rejects.toMatchObject({ status: 400 });
    await expect(createIdea(asha, goodIdea('A pdf instead of image', { fileIds: [(await imageFile(asha, { mime: 'application/pdf' })).id] }))).rejects.toMatchObject({ status: 400 });
    await expect(createIdea(asha, goodIdea('An infected file here', { fileIds: [(await imageFile(asha, { avStatus: 'infected' })).id] }))).rejects.toMatchObject({ status: 400 });
    await expect(createIdea(asha, goodIdea('A file used elsewhere', { fileIds: [(await imageFile(asha, { entityType: 'avatar', entityId: asha.userId })).id] }))).rejects.toMatchObject({ status: 400 });
    expect(await prisma.idea.count({ where: { title: { in: ['Four screenshots idea', 'Someone else file idea', 'Foreign institution file'] } } })).toBe(0); // nothing half-saved
  });
});

describe('Reviewer fixes L2, L3: size and scan status are checked when attaching, and the real upload tag binds', () => {
  it('L3 regression: a file the upload route tagged with the kind only (entityType idea or issue, no entityId) can be attached', async () => {
    const i = await imageFile(asha, { entityType: 'idea' }), j = await imageFile(asha, { entityType: 'issue' });
    const idea = await createIdea(asha, goodIdea('Tagged by the upload form', { fileIds: [i.id] }));
    const { issue } = await createIssue(asha, goodIssue('Tagged by the upload form too', { fileIds: [j.id] }));
    expect(await prisma.file.findUniqueOrThrow({ where: { id: i.id } })).toMatchObject({ entityType: 'idea', entityId: idea.idea.id });
    expect(await prisma.file.findUniqueOrThrow({ where: { id: j.id } })).toMatchObject({ entityType: 'issue', entityId: issue.id });
  });
  it('a file tagged for an idea cannot be attached to a report, and a file already bound to one parent cannot move to another', async () => {
    const f = await imageFile(asha, { entityType: 'idea' });
    await expect(createIssue(asha, goodIssue('Wrong kind of tag here', { fileIds: [f.id] }))).rejects.toMatchObject({ status: 400 });
    const g = await imageFile(asha);
    await createIdea(asha, goodIdea('First owner of the file', { fileIds: [g.id] }));
    await expect(createIdea(asha, goodIdea('Second owner of the file', { fileIds: [g.id] }))).rejects.toMatchObject({ status: 400 });
  });
  it('L2: a file over 5 MB is refused at attach time, and 5 MB exactly is allowed', async () => {
    await expect(createIdea(asha, goodIdea('Six megabyte screenshot', { fileIds: [(await imageFile(asha, { sizeBytes: 6 * 1048576 })).id] }))).rejects.toMatchObject({ status: 400 });
    await expect(createIdea(asha, goodIdea('Five megabyte screenshot', { fileIds: [(await imageFile(asha, { sizeBytes: 5 * 1048576 })).id] }))).resolves.toBeTruthy();
  });
  it('L3: a file still being scanned is refused, because it could not be opened later', async () => {
    await expect(createIdea(asha, goodIdea('Still being scanned file', { fileIds: [(await imageFile(asha, { avStatus: 'pending' })).id] }))).rejects.toMatchObject({ status: 400 });
    expect(await prisma.idea.count({ where: { title: 'Still being scanned file' } })).toBe(0);
  });
});

describe('who can open a screenshot', () => {
  it('AC-7: the author and an admin can; another learner and another institution cannot', async () => {
    const f = await imageFile(asha);
    await createIdea(asha, goodIdea('Who can open the file', { fileIds: [f.id] }));
    const asNotFound = async (c: Ctx) => readFile(c, f.id).then(() => 'read', e => (e as { status?: number }).status);
    // The bytes are not stored in a test database, so a permitted caller fails when loading them, not when checking permission.
    expect(await asNotFound(ravi)).toBe(404);
    expect(await asNotFound({ ...admin, tenantId: otherTenant.tenantId })).toBe(404);
    expect(await asNotFound(asha)).not.toBe(404);
    expect(await asNotFound(admin)).not.toBe(404);
  });
  it('L4: a moderator cannot open it, and an admin can only once it is attached (the free-text tag alone is not enough)', async () => {
    const attached = await imageFile(asha), loose = await imageFile(asha, { entityType: 'idea' });
    await createIdea(asha, goodIdea('Moderator cannot open this', { fileIds: [attached.id] }));
    const moderator: Ctx = { ...ravi, perms: [...(ravi.perms ?? []), 'community:moderate'] };
    const status = (c: Ctx, id: string) => readFile(c, id).then(() => 'read', e => (e as { status?: number }).status);
    expect(await status(moderator, attached.id)).toBe(404);
    expect(await status(admin, attached.id)).not.toBe(404);
    expect(await status(admin, loose.id)).toBe(404);
    expect(await status(asha, loose.id)).not.toBe(404);
  });
});
