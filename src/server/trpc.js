import { initTRPC, TRPCError } from '@trpc/server';
import { connectToDatabase } from '@/lib/db';
import User from '@/models/User';
import jwt from 'jsonwebtoken';
import { parse } from 'cookie';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_change_me';

export const createContext = async (opts) => {
  await connectToDatabase();
  const req = opts.req;
  const cookieHeader = req.headers.get('cookie') || '';
  const cookies = parse(cookieHeader);
  const token = cookies.token;

  let user = null;
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      user = await User.findById(decoded.userId).select('-password').lean();
      if (user) {
        user._id = user._id.toString();
      }
    } catch (err) {
      // Invalid/expired token
    }
  }

  return { user, resHeaders: new Headers() };
};

const t = initTRPC.context().create();

const isAuthed = t.middleware(({ next, ctx }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'You must be logged in' });
  }
  return next({
    ctx: { user: ctx.user },
  });
});

export const router = t.router;
export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(isAuthed);
