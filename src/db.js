import { MongoClient, ObjectId } from 'mongodb';
import dns from 'node:dns';

dns.setServers(['8.8.8.8', '1.1.1.1']);

let client;
let database;

let connecting;


export function connectDB() {
  connecting ||= (async () => {
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI is missing from environment variables');
    }

    client = new MongoClient(process.env.MONGODB_URI);
    await client.connect();
    database = client.db();

    await database.collection('payments').createIndex({ transactionId: 1 }, { unique: true });
    await database.collection('reviews').createIndex({ orderId: 1 }, { unique: true });
    await database.collection('listings').createIndex({ title: 'text', description: 'text' });

    return database;
  })().catch((e) => {
    connecting = undefined; 
    throw e;
  });

  return connecting;
}

export const db = () => database;
export const getMongoClient = () => client;

export const oid = (id) => {
  try {
    return new ObjectId(String(id));
  } catch {
    return null;
  }
};

export { ObjectId };