import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseStorage } from '../common/supabase-storage.js';
import type { Database } from '../db/database.js';
import type { FriendsService } from '../friends/friends.service.js';
import type { UsersRepository } from '../users/users.repository.js';
import { MeetProfileService } from './meet-profile.service.js';
import type { MeetService } from './meet.service.js';

const ME = '00000000-0000-4000-8000-00000000000a';
const THEM = '00000000-0000-4000-8000-00000000000b';

const setup = (o: { friend?: boolean; partner?: boolean; shows?: boolean }) => {
  const svc = new MeetProfileService(
    {} as Database,
    { isPartner: vi.fn(() => !!o.partner) } as unknown as MeetService,
    {
      areFriends: vi.fn().mockResolvedValue(!!o.friend),
    } as unknown as FriendsService,
    {
      meetShowPhotos: vi.fn().mockResolvedValue(!!o.shows),
    } as unknown as UsersRepository,
    {
      signedUrl: (b: string, f: string) =>
        Promise.resolve(`https://s/${b}/${f}`),
    } as unknown as SupabaseStorage,
  );
  const latest = vi
    .spyOn(
      svc as unknown as { latestPhotos: () => Promise<string[]> },
      'latestPhotos',
    )
    .mockResolvedValue([
      '/media/image-video/a.jpg',
      '/media/image-video/b.jpg',
    ]);
  return { svc, latest };
};

describe('MeetProfileService', () => {
  it('only for the person I am matched with, or a friend', async () => {
    const { svc } = setup({});
    await expect(svc.profile(ME, THEM)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("hides a stranger's photos unless they allowed it", async () => {
    const { svc, latest } = setup({ partner: true });
    await expect(svc.profile(ME, THEM)).resolves.toEqual({
      photos: [],
      hidden: true,
    });
    expect(latest).not.toHaveBeenCalled();
  });

  it('shows them when allowed, and always to friends', async () => {
    const allowed = setup({ partner: true, shows: true });
    await expect(allowed.svc.profile(ME, THEM)).resolves.toMatchObject({
      hidden: false,
      // Signed links straight to the storage, not through the API.
      photos: ['https://s/image-video/a.jpg', 'https://s/image-video/b.jpg'],
    });
    const friend = setup({ friend: true });
    await expect(friend.svc.profile(ME, THEM)).resolves.toMatchObject({
      hidden: false,
    });
  });
});
