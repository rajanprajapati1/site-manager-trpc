import { router, publicProcedure, protectedProcedure } from '../trpc';
import { TRPCError } from '@trpc/server';
import User from '@/models/User';
import Collection from '@/models/Collection';
import Site from '@/models/Site';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_change_me';

export const appRouter = router({
  register: publicProcedure
    .input(async (val) => {
      if (!val || typeof val !== 'object') throw new TRPCError({ code: 'BAD_REQUEST' });
      const { name, email, password } = val;
      if (!name || !email || !password) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Missing fields' });
      return { name, email, password };
    })
    .mutation(async ({ input }) => {
      const existing = await User.findOne({ email: input.email });
      if (existing) throw new TRPCError({ code: 'CONFLICT', message: 'User already exists' });

      const hashedPassword = await bcrypt.hash(input.password, 12);
      const user = await User.create({
        name: input.name,
        email: input.email,
        password: hashedPassword,
      });

      return { success: true, userId: user._id.toString() };
    }),

  login: publicProcedure
    .input(async (val) => {
      if (!val || typeof val !== 'object') throw new TRPCError({ code: 'BAD_REQUEST' });
      const { email, password } = val;
      if (!email || !password) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Missing fields' });
      return { email, password };
    })
    .mutation(async ({ input, ctx }) => {
      const user = await User.findOne({ email: input.email });
      if (!user) throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Invalid credentials' });

      const isMatch = await bcrypt.compare(input.password, user.password);
      if (!isMatch) throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Invalid credentials' });

      const token = jwt.sign({ userId: user._id }, JWT_SECRET, { expiresIn: '7d' });

      ctx.resHeaders.append(
        'Set-Cookie',
        `token=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${60 * 60 * 24 * 7}`
      );

      return { success: true, name: user.name, email: user.email };
    }),

  logout: publicProcedure.mutation(({ ctx }) => {
    ctx.resHeaders.append(
      'Set-Cookie',
      `token=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`
    );
    return { success: true };
  }),

  me: protectedProcedure.query(({ ctx }) => {
    return ctx.user;
  }),

  hello: publicProcedure.query(() => {
    return { message: "Hello from tRPC!" };
  }),

  getCollections: protectedProcedure.query(async ({ ctx }) => {
    const list = await Collection.find({ userId: ctx.user._id }).sort({ createdAt: -1 }).lean();
    return Promise.all(list.map(async (col) => {
      const siteCount = await Site.countDocuments({ collectionId: col._id });
      return {
        ...col,
        _id: col._id.toString(),
        userId: col.userId.toString(),
        siteCount,
      };
    }));
  }),

  getPublicCollections: publicProcedure.query(async () => {
    const list = await Collection.find({ isPublic: true }).sort({ createdAt: -1 }).lean();
    return Promise.all(list.map(async (col) => {
      const siteCount = await Site.countDocuments({ collectionId: col._id });
      const owner = await User.findById(col.userId).select('name').lean();
      return {
        ...col,
        _id: col._id.toString(),
        userId: col.userId.toString(),
        siteCount,
        ownerName: owner ? owner.name : 'System User',
      };
    }));
  }),

  getAllPublicSites: publicProcedure.query(async () => {
    const publicCols = await Collection.find({ isPublic: true }).select('_id').lean();
    const colIds = publicCols.map((c) => c._id);
    const sites = await Site.find({ collectionId: { $in: colIds } }).sort({ createdAt: -1 }).lean();
    return sites.map((site) => ({
      ...site,
      _id: site._id.toString(),
      collectionId: site.collectionId.toString(),
      userId: site.userId.toString(),
    }));
  }),

  getCollectionById: publicProcedure
    .input(async (val) => {
      if (typeof val !== 'string') throw new TRPCError({ code: 'BAD_REQUEST' });
      return val;
    })
    .query(async ({ input, ctx }) => {
      const col = await Collection.findById(input).lean();
      if (!col) throw new TRPCError({ code: 'NOT_FOUND' });

      if (!col.isPublic) {
        if (!ctx.user || ctx.user._id !== col.userId.toString()) {
          throw new TRPCError({ code: 'UNAUTHORIZED' });
        }
      }

      const siteCount = await Site.countDocuments({ collectionId: col._id });
      const owner = await User.findById(col.userId).select('name').lean();

      return {
        ...col,
        _id: col._id.toString(),
        userId: col.userId.toString(),
        siteCount,
        ownerName: owner ? owner.name : 'Curator',
      };
    }),

  createCollection: protectedProcedure
    .input(async (val) => {
      if (!val || typeof val !== 'object') throw new TRPCError({ code: 'BAD_REQUEST' });
      const { name, description, isPublic } = val;
      if (!name) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Name is required' });
      return { name, description: description || '', isPublic: !!isPublic };
    })
    .mutation(async ({ input, ctx }) => {
      const col = await Collection.create({
        name: input.name,
        description: input.description,
        isPublic: input.isPublic,
        userId: ctx.user._id,
      });
      return { success: true, collectionId: col._id.toString(), name: col.name };
    }),

  toggleCollectionPrivacy: protectedProcedure
    .input(async (val) => {
      if (typeof val !== 'string') throw new TRPCError({ code: 'BAD_REQUEST' });
      return val;
    })
    .mutation(async ({ input, ctx }) => {
      const col = await Collection.findById(input);
      if (!col) throw new TRPCError({ code: 'NOT_FOUND' });
      if (col.userId.toString() !== ctx.user._id) throw new TRPCError({ code: 'UNAUTHORIZED' });

      col.isPublic = !col.isPublic;
      await col.save();
      return { success: true, isPublic: col.isPublic };
    }),

  deleteCollection: protectedProcedure
    .input(async (val) => {
      if (typeof val !== 'string') throw new TRPCError({ code: 'BAD_REQUEST' });
      return val;
    })
    .mutation(async ({ input, ctx }) => {
      const col = await Collection.findById(input);
      if (!col) throw new TRPCError({ code: 'NOT_FOUND' });
      if (col.userId.toString() !== ctx.user._id) throw new TRPCError({ code: 'UNAUTHORIZED' });

      await Site.deleteMany({ collectionId: col._id });
      await Collection.findByIdAndDelete(col._id);
      return { success: true };
    }),

  getSitesInCollection: publicProcedure
    .input(async (val) => {
      if (typeof val !== 'string') throw new TRPCError({ code: 'BAD_REQUEST' });
      return val;
    })
    .query(async ({ input, ctx }) => {
      const col = await Collection.findById(input).lean();
      if (!col) throw new TRPCError({ code: 'NOT_FOUND' });

      if (!col.isPublic) {
        if (!ctx.user || ctx.user._id !== col.userId.toString()) {
          throw new TRPCError({ code: 'UNAUTHORIZED' });
        }
      }

      const sites = await Site.find({ collectionId: input }).sort({ createdAt: -1 }).lean();
      return sites.map((s) => ({
        ...s,
        _id: s._id.toString(),
        collectionId: s.collectionId.toString(),
        userId: s.userId.toString(),
      }));
    }),

  createSite: protectedProcedure
    .input(async (val) => {
      if (!val || typeof val !== 'object') throw new TRPCError({ code: 'BAD_REQUEST' });
      const { title, url, description, collectionId } = val;
      if (!title || !url || !collectionId) throw new TRPCError({ code: 'BAD_REQUEST' });
      return { title, url, description: description || '', collectionId };
    })
    .mutation(async ({ input, ctx }) => {
      const col = await Collection.findById(input.collectionId);
      if (!col) throw new TRPCError({ code: 'NOT_FOUND' });
      if (col.userId.toString() !== ctx.user._id) throw new TRPCError({ code: 'UNAUTHORIZED' });

      const site = await Site.create({
        title: input.title,
        url: input.url,
        description: input.description,
        collectionId: input.collectionId,
        userId: ctx.user._id,
      });
      return { success: true, siteId: site._id.toString() };
    }),

  deleteSite: protectedProcedure
    .input(async (val) => {
      if (typeof val !== 'string') throw new TRPCError({ code: 'BAD_REQUEST' });
      return val;
    })
    .mutation(async ({ input, ctx }) => {
      const site = await Site.findById(input);
      if (!site) throw new TRPCError({ code: 'NOT_FOUND' });
      if (site.userId.toString() !== ctx.user._id) throw new TRPCError({ code: 'UNAUTHORIZED' });

      await Site.findByIdAndDelete(site._id);
      return { success: true };
    }),
});
