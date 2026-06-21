import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { appRouter } from '@/server/routers/_app';
import { createContext } from '@/server/trpc';

const handler = (req) =>
  fetchRequestHandler({
    endpoint: '/api/trpc',
    req,
    router: appRouter,
    createContext: () => createContext({ req }),
    responseMeta: ({ ctx }) => {
      if (ctx?.resHeaders) {
        return { headers: Object.fromEntries(ctx.resHeaders.entries()) };
      }
      return {};
    },
  });

export { handler as GET, handler as POST };
