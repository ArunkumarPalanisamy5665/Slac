import { PrismaClient, WorkspaceRole, ChannelType, ChannelRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding development database...');

  const passwordHash = await bcrypt.hash('Password123!', 10);

  // 1. Create demo users
  const owner = await prisma.user.upsert({
    where: { email: 'owner@slac.test' },
    update: {},
    create: {
      email: 'owner@slac.test',
      displayName: 'Alice Owner',
      passwordHash,
      avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
      statusText: 'Building something great 🚀',
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@slac.test' },
    update: {},
    create: {
      email: 'admin@slac.test',
      displayName: 'Bob Admin',
      passwordHash,
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      statusText: 'Reviewing PRs 👨‍💻',
    },
  });

  const member = await prisma.user.upsert({
    where: { email: 'member@slac.test' },
    update: {},
    create: {
      email: 'member@slac.test',
      displayName: 'Charlie Member',
      passwordHash,
      avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
      statusText: 'In a focus block 🎧',
    },
  });

  const guest = await prisma.user.upsert({
    where: { email: 'guest@slac.test' },
    update: {},
    create: {
      email: 'guest@slac.test',
      displayName: 'Dana Guest',
      passwordHash,
      avatarUrl: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150',
      statusText: 'Contractor / Partner',
    },
  });

  // 2. Create demo workspace
  const workspace = await prisma.workspace.upsert({
    where: { slug: 'acme-corp' },
    update: {},
    create: {
      name: 'Acme Corporation',
      slug: 'acme-corp',
      ownerId: owner.id,
      iconUrl: 'https://images.unsplash.com/photo-1560179707-f14e90ef3623?w=150',
    },
  });

  // 3. Workspace memberships
  const memberships = [
    { userId: owner.id, role: WorkspaceRole.OWNER },
    { userId: admin.id, role: WorkspaceRole.ADMIN },
    { userId: member.id, role: WorkspaceRole.MEMBER },
    { userId: guest.id, role: WorkspaceRole.GUEST },
  ];

  for (const m of memberships) {
    await prisma.workspaceMembership.upsert({
      where: {
        workspaceId_userId: {
          workspaceId: workspace.id,
          userId: m.userId,
        },
      },
      update: { role: m.role },
      create: {
        workspaceId: workspace.id,
        userId: m.userId,
        role: m.role,
      },
    });
  }

  // 4. Create channels
  const generalChannel = await prisma.channel.upsert({
    where: {
      workspaceId_name: {
        workspaceId: workspace.id,
        name: 'general',
      },
    },
    update: {},
    create: {
      workspaceId: workspace.id,
      name: 'general',
      topic: 'Company-wide announcements and team discussions',
      type: ChannelType.PUBLIC,
      creatorId: owner.id,
    },
  });

  const engineeringChannel = await prisma.channel.upsert({
    where: {
      workspaceId_name: {
        workspaceId: workspace.id,
        name: 'engineering',
      },
    },
    update: {},
    create: {
      workspaceId: workspace.id,
      name: 'engineering',
      topic: 'Architecture, bugs, releases, and developer sync',
      type: ChannelType.PUBLIC,
      creatorId: admin.id,
    },
  });

  const leadershipChannel = await prisma.channel.upsert({
    where: {
      workspaceId_name: {
        workspaceId: workspace.id,
        name: 'leadership',
      },
    },
    update: {},
    create: {
      workspaceId: workspace.id,
      name: 'leadership',
      topic: 'Confidential executive discussions',
      type: ChannelType.PRIVATE,
      creatorId: owner.id,
    },
  });

  // 5. Channel memberships
  // Everyone in #general
  for (const u of [owner, admin, member, guest]) {
    await prisma.channelMembership.upsert({
      where: { channelId_userId: { channelId: generalChannel.id, userId: u.id } },
      update: {},
      create: {
        channelId: generalChannel.id,
        userId: u.id,
        role: u.id === owner.id ? ChannelRole.ADMIN : ChannelRole.MEMBER,
      },
    });
  }

  // Owner, Admin, Member in #engineering
  for (const u of [owner, admin, member]) {
    await prisma.channelMembership.upsert({
      where: { channelId_userId: { channelId: engineeringChannel.id, userId: u.id } },
      update: {},
      create: {
        channelId: engineeringChannel.id,
        userId: u.id,
        role: u.id === admin.id ? ChannelRole.ADMIN : ChannelRole.MEMBER,
      },
    });
  }

  // Only Owner and Admin in #leadership
  for (const u of [owner, admin]) {
    await prisma.channelMembership.upsert({
      where: { channelId_userId: { channelId: leadershipChannel.id, userId: u.id } },
      update: {},
      create: {
        channelId: leadershipChannel.id,
        userId: u.id,
        role: ChannelRole.ADMIN,
      },
    });
  }

  // 6. Sample messages
  const existingMessage = await prisma.message.findFirst({
    where: { channelId: generalChannel.id },
  });

  if (!existingMessage) {
    await prisma.message.create({
      data: {
        channelId: generalChannel.id,
        authorId: owner.id,
        content: 'Welcome to the Slac collaboration platform! 👋',
      },
    });

    await prisma.message.create({
      data: {
        channelId: generalChannel.id,
        authorId: admin.id,
        content: 'Excited to be here. Let us build high quality features!',
      },
    });
  }

  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
