const fs = require('node:fs');

function toEinval(err) {
  if (err && err.code === 'EISDIR') {
    err.code = 'EINVAL';
    err.errno = -4071;
  }
  return err;
}

const origReadlink = fs.readlink.bind(fs);
fs.readlink = function (path, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    return origReadlink(path, (err, link) => callback(toEinval(err), link));
  }
  return origReadlink(path, options, (err, link) => callback(toEinval(err), link));
};

const origReadlinkSync = fs.readlinkSync.bind(fs);
fs.readlinkSync = function (path, options) {
  try {
    return origReadlinkSync(path, options);
  } catch (err) {
    throw toEinval(err);
  }
};

if (fs.promises && fs.promises.readlink) {
  const origPromisesReadlink = fs.promises.readlink.bind(fs.promises);
  fs.promises.readlink = async function (path, options) {
    try {
      return await origPromisesReadlink(path, options);
    } catch (err) {
      throw toEinval(err);
    }
  };
}
