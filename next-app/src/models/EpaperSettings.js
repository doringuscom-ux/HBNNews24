const mongoose = require('mongoose');

// Single document holding the e-paper layout settings chosen in the admin panel.
const epaperSettingsSchema = new mongoose.Schema({
    key: { type: String, default: 'main', unique: true },
    settings: { type: mongoose.Schema.Types.Mixed, default: {} },
    updatedBy: { type: String, default: '' },
}, { timestamps: true, minimize: false });

module.exports = mongoose.models.EpaperSettings || mongoose.model('EpaperSettings', epaperSettingsSchema);
