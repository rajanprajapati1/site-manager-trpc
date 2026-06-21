import mongoose from 'mongoose';

const SiteSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Please provide a site title'],
    trim: true,
  },
  url: {
    type: String,
    required: [true, 'Please provide a site URL'],
    trim: true,
  },
  description: {
    type: String,
    trim: true,
  },
  collectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Collection',
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
}, {
  timestamps: true,
});

export default mongoose.models.Site || mongoose.model('Site', SiteSchema);
