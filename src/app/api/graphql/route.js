// src/app/api/graphql/route.js
import { ApolloServer } from '@apollo/server';
import { startServerAndCreateNextHandler } from '@as-integrations/next';

// 1. Define your GraphQL schema (TypeDefs)
const typeDefs = `#graphql
  type Query {
    graphqlHello: String
  }
`;

// 2. Define your resolvers
const resolvers = {
  Query: {
    graphqlHello: () => 'Hello from GraphQL!',
  },
};

const server = new ApolloServer({
  typeDefs,
  resolvers,
});

const handler = startServerAndCreateNextHandler(server);

export { handler as GET, handler as POST };
