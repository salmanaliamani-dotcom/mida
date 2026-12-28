"""Build an ONNX graph of RRDBNet (Real-ESRGAN anime 6B) straight from the .pth
weights (no torch needed) and upscale images 4x with onnxruntime, tile by tile."""
import sys, zipfile, pickle, io
from collections import OrderedDict
import numpy as np
import onnx
from onnx import helper, TensorProto, numpy_helper
import onnxruntime as ort
from PIL import Image


def load_pth(path):
    zf = zipfile.ZipFile(path)
    pkl = [n for n in zf.namelist() if n.endswith('data.pkl')][0]
    prefix = pkl[:-len('data.pkl')]

    def rebuild(storage, offset, size, stride, requires_grad=False, hooks=None, meta=None):
        n = int(np.prod(size)) if len(size) else 1
        return storage[offset:offset + n].reshape(size).copy()

    class U(pickle.Unpickler):
        def find_class(self, mod, name):
            if mod == 'torch._utils' and name == '_rebuild_tensor_v2':
                return rebuild
            if mod == 'torch' and name.endswith('Storage'):
                return name
            if mod == 'collections' and name == 'OrderedDict':
                return OrderedDict
            raise pickle.UnpicklingError(f'blocked {mod}.{name}')

        def persistent_load(self, pid):
            _, typ, key, loc, numel = pid
            assert typ == 'FloatStorage', typ
            return np.frombuffer(zf.read(f'{prefix}data/{key}'), dtype=np.float32)

    return U(io.BytesIO(zf.read(pkl))).load()


def build_onnx(sd, num_block=6, out='rrdb.onnx'):
    nodes, inits = [], []
    cnt = [0]

    def uid(p):
        cnt[0] += 1
        return f'{p}_{cnt[0]}'

    def conv(x, key):
        w, b = sd[key + '.weight'], sd[key + '.bias']
        wn, bn = uid('w'), uid('b')
        inits.append(numpy_helper.from_array(w, wn))
        inits.append(numpy_helper.from_array(b, bn))
        o = uid('conv')
        nodes.append(helper.make_node('Conv', [x, wn, bn], [o], kernel_shape=[3, 3], pads=[1, 1, 1, 1]))
        return o

    def lrelu(x):
        o = uid('lr')
        nodes.append(helper.make_node('LeakyRelu', [x], [o], alpha=0.2))
        return o

    def cat(xs):
        o = uid('cat')
        nodes.append(helper.make_node('Concat', xs, [o], axis=1))
        return o

    inits.append(numpy_helper.from_array(np.array(0.2, dtype=np.float32), 'c02'))
    inits.append(numpy_helper.from_array(np.array([1, 1, 2, 2], dtype=np.float32), 'scales'))

    def res(x, y):  # y*0.2 + x
        m = uid('mul')
        nodes.append(helper.make_node('Mul', [y, 'c02'], [m]))
        o = uid('add')
        nodes.append(helper.make_node('Add', [m, x], [o]))
        return o

    def up(x):
        o = uid('up')
        nodes.append(helper.make_node('Resize', [x, '', 'scales'], [o], mode='nearest'))
        return o

    def rdb(x, p):
        x1 = lrelu(conv(x, p + '.conv1'))
        x2 = lrelu(conv(cat([x, x1]), p + '.conv2'))
        x3 = lrelu(conv(cat([x, x1, x2]), p + '.conv3'))
        x4 = lrelu(conv(cat([x, x1, x2, x3]), p + '.conv4'))
        x5 = conv(cat([x, x1, x2, x3, x4]), p + '.conv5')
        return res(x, x5)

    feat = conv('input', 'conv_first')
    body = feat
    for i in range(num_block):
        o = rdb(body, f'body.{i}.rdb1')
        o = rdb(o, f'body.{i}.rdb2')
        o = rdb(o, f'body.{i}.rdb3')
        body = res(body, o)
    body = conv(body, 'conv_body')
    s = uid('add')
    nodes.append(helper.make_node('Add', [feat, body], [s]))
    f = lrelu(conv(up(s), 'conv_up1'))
    f = lrelu(conv(up(f), 'conv_up2'))
    f = conv(lrelu(conv(f, 'conv_hr')), 'conv_last')
    nodes.append(helper.make_node('Identity', [f], ['output']))
    g = helper.make_graph(
        nodes, 'rrdb',
        [helper.make_tensor_value_info('input', TensorProto.FLOAT, [1, 3, None, None])],
        [helper.make_tensor_value_info('output', TensorProto.FLOAT, [1, 3, None, None])],
        inits)
    m = helper.make_model(g, opset_imports=[helper.make_opsetid('', 13)])
    m.ir_version = 8
    onnx.save(m, out)
    return out


def upscale(sess, img, tile=256, pad=16, scale=4):
    """img: HxWx3 uint8 -> 4x upscaled uint8"""
    h, w, _ = img.shape
    x = img.astype(np.float32) / 255.0
    out = np.zeros((h * scale, w * scale, 3), dtype=np.float32)
    for ty in range(0, h, tile):
        for tx in range(0, w, tile):
            y0, y1 = max(ty - pad, 0), min(ty + tile + pad, h)
            x0, x1 = max(tx - pad, 0), min(tx + tile + pad, w)
            patch = x[y0:y1, x0:x1].transpose(2, 0, 1)[None]
            res = sess.run(None, {'input': patch})[0][0].transpose(1, 2, 0)
            cy0, cx0 = (ty - y0) * scale, (tx - x0) * scale
            th, tw = min(tile, h - ty) * scale, min(tile, w - tx) * scale
            out[ty * scale:ty * scale + th, tx * scale:tx * scale + tw] = res[cy0:cy0 + th, cx0:cx0 + tw]
        print('row', ty, flush=True)
    return (np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)


if __name__ == '__main__':
    sd = load_pth('RealESRGAN_x4plus_anime_6B.pth' if __import__('os').path.exists('RealESRGAN_x4plus_anime_6B.pth') else 'anime6b.pth')
    sd = sd.get('params_ema', sd.get('params', sd))
    print(len(sd), list(sd.keys())[:4])
    build_onnx(sd)
    so = ort.SessionOptions()
    so.intra_op_num_threads = 4
    sess = ort.InferenceSession('rrdb.onnx', so, providers=['CPUExecutionProvider'])
    for name in sys.argv[1:]:
        img = np.array(Image.open(name).convert('RGB'))
        up = upscale(sess, img)
        Image.fromarray(up).save(name.replace('.png', '_x4.png'))
        print('done', name, up.shape, flush=True)
